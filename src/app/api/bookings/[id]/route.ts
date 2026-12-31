import { NextRequest, NextResponse } from "next/server";
import {
  dbGetBookingById,
  dbGetCoachById,
  dbGetLocationById,
  dbGetServiceById,
  dbListBookings,
  dbUpdateBooking,
} from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";
import { addMinutes } from "@/lib/availability";
import { isProCoach } from "@/lib/coachTier";
import { sendCancellationEmail, sendRescheduledEmail } from "@/lib/email";
import {
  sendBookingCancelledPushNotifications,
  sendBookingUpdatedPushNotifications,
} from "@/lib/push";
import { calculatePlatformFeeCents, getStripeServer } from "@/lib/stripe";

async function checkBookingAccess(
  request: NextRequest,
  booking: { coachId: string; contactEmail: string; confirmationCode: string },
  providedCode?: string | null,
  providedEmail?: string | null
): Promise<{
  allowed: boolean;
  isCoachOrAdmin: boolean;
}> {
  const auth = await verifyRequestUser(request);
  if (auth.ok) {
    const bookingCoach = await dbGetCoachById(booking.coachId);
    const isCoachOrAdmin =
      auth.isAdmin ||
      auth.linkedCoachId === booking.coachId ||
      Boolean(
        bookingCoach &&
          bookingCoach.email.trim().toLowerCase() === auth.email.toLowerCase()
      );
    const isBookingParent =
      auth.email.toLowerCase() === booking.contactEmail.trim().toLowerCase();
    if (isCoachOrAdmin || isBookingParent) {
      return { allowed: true, isCoachOrAdmin };
    }
  }

  // Allow guest parent access ONLY when BOTH confirmationCode AND contactEmail match
  const codeOk =
    Boolean(providedCode) &&
    providedCode!.trim().toUpperCase() ===
      booking.confirmationCode.trim().toUpperCase();
  const emailOk =
    Boolean(providedEmail) &&
    providedEmail!.trim().toLowerCase() ===
      booking.contactEmail.trim().toLowerCase();

  if (codeOk && emailOk) {
    return { allowed: true, isCoachOrAdmin: false };
  }

  return { allowed: false, isCoachOrAdmin: false };
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const booking = await dbGetBookingById(id);

  if (!booking) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const access = await checkBookingAccess(
    request,
    booking,
    searchParams.get("code"),
    searchParams.get("email")
  );

  if (!access.allowed) {
    return NextResponse.json(
      {
        error:
          "Forbidden: sign in with the booking email or provide your confirmation code and email.",
      },
      { status: 403 }
    );
  }

  return NextResponse.json({ booking });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const existing = await dbGetBookingById(id);
  if (!existing) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }

  const body = (await request.json()) as {
    action?: string;
    cancelMode?:
      | "parent_cancel"
      | "issue_credit"
      | "coach_refund"
      | "coach_refund_stub";
    note?: string;
    date?: string;
    startTime?: string;
    serviceId?: string;
    optionId?: string;
    code?: string;
    email?: string;
  };

  const access = await checkBookingAccess(
    request,
    existing,
    body.code,
    body.email
  );

  if (body.action === "cancel") {
    if (!access.allowed) {
      return NextResponse.json(
        {
          error:
            "Forbidden: only the booking family, assigned coach, or admin can cancel this reservation.",
        },
        { status: 403 }
      );
    }

    const cancelMode = body.cancelMode || "parent_cancel";
    const isPaidOnline =
      existing.paymentStatus === "paid" &&
      Boolean(existing.stripePaymentIntentId);
    const isPaidDirectly =
      Boolean(existing.paidDirectly) ||
      (existing.paymentStatus === "paid" && !existing.stripePaymentIntentId);
    const isUnpaid = !isPaidOnline && !isPaidDirectly;

    if (cancelMode === "coach_refund_stub" || cancelMode === "coach_refund") {
      if (!access.isCoachOrAdmin) {
        return NextResponse.json(
          {
            error:
              "Forbidden: only the assigned coach or admin can issue a coach-cancellation refund.",
          },
          { status: 403 }
        );
      }

      if (isUnpaid) {
        const updated = await dbUpdateBooking(existing.id, {
          status: "cancelled",
          paymentStatus: "cancelled",
          cancelledBy: "coach",
        });
        try {
          const coach = await dbGetCoachById(existing.coachId);
          if (coach) {
            if (isProCoach(coach)) {
              await sendCancellationEmail(updated || existing, coach, {
                isCoachRefund: false,
                cancelledByCoach: true,
                paymentContext: "unpaid",
              });
            }
            await sendBookingCancelledPushNotifications(
              updated || existing,
              coach,
              { cancelledByCoach: true }
            );
          }
        } catch (err) {
          console.error("Cancellation notification warning:", err);
        }
        const msg =
          "Booking cancelled by coach — no payment had been collected.";
        return NextResponse.json({
          booking: updated,
          cancelMessage: msg,
          refundStubMessage: msg,
        });
      }

      if (isPaidDirectly) {
        const updated = await dbUpdateBooking(existing.id, {
          status: "cancelled",
          paymentStatus: "refunded",
          cancelledBy: "coach",
        });
        try {
          const coach = await dbGetCoachById(existing.coachId);
          if (coach) {
            if (isProCoach(coach)) {
              await sendCancellationEmail(updated || existing, coach, {
                isCoachRefund: true,
                cancelledByCoach: true,
                paymentContext: "paid_directly",
              });
            }
            await sendBookingCancelledPushNotifications(
              updated || existing,
              coach,
              { cancelledByCoach: true }
            );
          }
        } catch (err) {
          console.error("Cancellation notification warning:", err);
        }
        const msg =
          "Coach cancellation recorded. Since this was paid directly (Venmo/Zelle/Cash), please refund the family directly.";
        return NextResponse.json({
          booking: updated,
          cancelMessage: msg,
          refundStubMessage: msg,
        });
      }

      const stripe = getStripeServer();
      let stripeRefundId: string | undefined;
      let issuedLiveRefund = false;
      if (
        stripe &&
        existing.stripePaymentIntentId &&
        existing.paymentStatus === "paid"
      ) {
        try {
          const refund = await stripe.refunds.create({
            payment_intent: existing.stripePaymentIntentId,
            reverse_transfer: true,
            refund_application_fee: false,
          });
          stripeRefundId = refund.id;
          issuedLiveRefund = true;

          // Refund only CheerSphere's 1.5% platform fee back to the coach (coach covers original Stripe fee)
          try {
            const pi = await stripe.paymentIntents.retrieve(
              existing.stripePaymentIntentId,
              { expand: ["latest_charge.application_fee"] }
            );
            const latestCharge =
              typeof pi.latest_charge === "object" && pi.latest_charge
                ? pi.latest_charge
                : null;
            const appFeeObj =
              latestCharge &&
              typeof latestCharge.application_fee === "object" &&
              latestCharge.application_fee
                ? latestCharge.application_fee
                : null;
            const appFeeId =
              appFeeObj?.id ||
              (typeof latestCharge?.application_fee === "string"
                ? latestCharge.application_fee
                : null);
            if (appFeeId) {
              const paidCents = latestCharge?.amount || existing.priceCents;
              const metadataFeeCents = Number(
                pi.metadata?.platformFeeCents || 0
              );
              const platformFeeRefundCents =
                metadataFeeCents > 0
                  ? metadataFeeCents
                  : calculatePlatformFeeCents(paidCents);
              const maxRefundable =
                appFeeObj && typeof appFeeObj.amount === "number"
                  ? Math.max(
                      0,
                      appFeeObj.amount - (appFeeObj.amount_refunded || 0)
                    )
                  : platformFeeRefundCents;
              const refundAmount = Math.min(
                platformFeeRefundCents,
                maxRefundable
              );
              if (refundAmount > 0) {
                await stripe.applicationFees.createRefund(appFeeId, {
                  amount: refundAmount,
                });
              }
            }
          } catch (feeRefundErr) {
            console.error(
              "Stripe platform fee partial refund warning:",
              feeRefundErr
            );
          }
        } catch (err) {
          console.error("Stripe automatic refund error:", err);
          return NextResponse.json(
            {
              error:
                "Unable to issue the Stripe refund automatically. Please retry or refund in Stripe Dashboard.",
            },
            { status: 502 }
          );
        }
      }

      const updated = await dbUpdateBooking(existing.id, {
        status: "cancelled",
        paymentStatus: "refunded",
        cancelledBy: "coach",
        ...(stripeRefundId ? { stripeRefundId } : {}),
      });
      try {
        const coach = await dbGetCoachById(existing.coachId);
        if (coach) {
          if (isProCoach(coach)) {
            await sendCancellationEmail(updated || existing, coach, {
              isCoachRefund: true,
              cancelledByCoach: true,
              paymentContext: "stripe_paid",
            });
          }
          await sendBookingCancelledPushNotifications(
            updated || existing,
            coach,
            { cancelledByCoach: true }
          );
        }
      } catch (err) {
        console.error("Cancellation notification warning:", err);
      }
      const msg = issuedLiveRefund
        ? "Coach cancellation recorded and full Stripe refund issued automatically."
        : "Coach cancellation recorded — full refund will process automatically once Stripe Connect is active.";
      return NextResponse.json({
        booking: updated,
        cancelMessage: msg,
        refundStubMessage: msg,
      });
    }

    // Default: Parent cancellation or no-show -> no refunds or credits per unified policy
    const updated = await dbUpdateBooking(existing.id, {
      status: "cancelled",
      paymentStatus: isPaidOnline ? "paid" : "cancelled",
      cancelledBy: "parent",
    });
    try {
      const coach = await dbGetCoachById(existing.coachId);
      if (coach) {
        if (isProCoach(coach)) {
          await sendCancellationEmail(updated || existing, coach, {
            isCoachRefund: false,
            cancelledByCoach: false,
            paymentContext: isUnpaid
              ? "unpaid"
              : isPaidOnline
              ? "stripe_paid"
              : "paid_directly",
          });
        }
        await sendBookingCancelledPushNotifications(updated || existing, coach, {
          cancelledByCoach: false,
        });
      }
    } catch (err) {
      console.error("Cancellation notification warning:", err);
    }
    return NextResponse.json({
      booking: updated,
      cancelMessage: isUnpaid
        ? "Booking cancelled — no payment had been collected."
        : "Booking cancelled (no refund/credit per cancellation policy).",
    });
  }

  if (
    body.action === "toggle_paid" ||
    body.action === "toggle_flag" ||
    body.action === "reschedule"
  ) {
    if (!access.isCoachOrAdmin) {
      return NextResponse.json(
        {
          error:
            "Forbidden: only the assigned coach or admin can modify this booking.",
        },
        { status: 403 }
      );
    }
  }

  if (body.action === "reschedule") {
    const nextDate = body.date?.trim() || existing.date;
    const nextStart = body.startTime?.trim();
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(nextDate) ||
      !nextStart ||
      !/^\d{2}:\d{2}$/.test(nextStart)
    ) {
      return NextResponse.json(
        { error: "Valid date (YYYY-MM-DD) and startTime (HH:mm) are required." },
        { status: 400 }
      );
    }
    let nextServiceId = existing.serviceId;
    let nextOptionId = existing.optionId;
    let nextServiceTitle = existing.serviceTitle;
    let nextDuration = existing.durationMinutes || 60;
    let nextPriceCents = existing.priceCents;

    if (
      body.serviceId &&
      (body.serviceId !== existing.serviceId ||
        (body.optionId && body.optionId !== existing.optionId))
    ) {
      const targetService = await dbGetServiceById(body.serviceId);
      if (!targetService || targetService.coachId !== existing.coachId) {
        return NextResponse.json(
          { error: "Selected lesson does not belong to this coach." },
          { status: 400 }
        );
      }
      const targetOption =
        (body.optionId
          ? targetService.options.find((o) => o.id === body.optionId)
          : undefined) || targetService.options[0];
      if (!targetOption) {
        return NextResponse.json(
          { error: "Selected lesson duration option not found." },
          { status: 400 }
        );
      }
      const isPaidOnline =
        existing.paymentStatus === "paid" &&
        Boolean(existing.stripePaymentIntentId);
      if (isPaidOnline && targetOption.priceCents !== existing.priceCents) {
        return NextResponse.json(
          {
            error:
              "This lesson was already paid online via Stripe at a different price. Switch to a same-price lesson, or cancel/refund and rebook for a different price.",
          },
          { status: 400 }
        );
      }
      nextServiceId = targetService.id;
      nextOptionId = targetOption.id;
      nextServiceTitle = targetService.title;
      nextDuration = targetOption.durationMinutes;
      nextPriceCents = targetOption.priceCents;
    }

    const nextEnd = addMinutes(nextStart, nextDuration);
    const toMins = (hhmm: string) => {
      const [h, m] = hhmm.split(":").map(Number);
      return (h || 0) * 60 + (m || 0);
    };
    const nextStartMin = toMins(nextStart);
    const nextEndMin = toMins(nextEnd);
    const allBookings = await dbListBookings();
    const conflict = allBookings.find(
      (b) =>
        b.id !== existing.id &&
        b.status !== "cancelled" &&
        b.coachId === existing.coachId &&
        b.date === nextDate &&
        nextStartMin < toMins(b.endTime) &&
        nextEndMin > toMins(b.startTime)
    );
    if (conflict) {
      return NextResponse.json(
        {
          error: `Time conflict: ${conflict.athleteName} is already booked ${conflict.startTime}–${conflict.endTime} on ${nextDate}.`,
        },
        { status: 409 }
      );
    }

    const timeChanged =
      nextDate !== existing.date ||
      nextStart !== existing.startTime ||
      nextEnd !== existing.endTime;

    const updated = await dbUpdateBooking(existing.id, {
      date: nextDate,
      startTime: nextStart,
      endTime: nextEnd,
      serviceId: nextServiceId,
      optionId: nextOptionId,
      serviceTitle: nextServiceTitle,
      durationMinutes: nextDuration,
      priceCents: nextPriceCents,
      reminder24hSentAt: timeChanged ? null : existing.reminder24hSentAt,
      ...(timeChanged
        ? {
            rescheduledFrom: {
              date: existing.date,
              startTime: existing.startTime,
              endTime: existing.endTime,
              updatedAt: new Date().toISOString(),
            },
          }
        : {}),
    });
    try {
      const [coach, location] = await Promise.all([
        dbGetCoachById(existing.coachId),
        dbGetLocationById(existing.locationId),
      ]);
      if (coach) {
        if (isProCoach(coach)) {
          await sendRescheduledEmail(updated || existing, coach, location);
        }
        await sendBookingUpdatedPushNotifications(updated || existing, coach);
      }
    } catch (err) {
      console.error("Rescheduled notification warning:", err);
    }
    return NextResponse.json({ booking: updated });
  }

  if (body.action === "toggle_paid") {
    const updated = await dbUpdateBooking(existing.id, {
      paidDirectly: !existing.paidDirectly,
      nonPaymentFlagged: !existing.paidDirectly
        ? false
        : existing.nonPaymentFlagged,
    });
    return NextResponse.json({ booking: updated });
  }

  if (body.action === "toggle_flag") {
    const nextFlag = !existing.nonPaymentFlagged;
    const updated = await dbUpdateBooking(existing.id, {
      nonPaymentFlagged: nextFlag,
      nonPaymentNote: nextFlag
        ? body.note?.trim() || "Unpaid / no-show flagged by coach"
        : undefined,
      paidDirectly: nextFlag ? false : existing.paidDirectly,
    });
    return NextResponse.json({ booking: updated });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
