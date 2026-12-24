import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  dbCreateLessonCredit,
  dbGetBookingById,
  dbGetCoachById,
  dbListBookings,
  dbUpdateBooking,
} from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";
import { addMinutes } from "@/lib/availability";
import { isProCoach } from "@/lib/coachTier";
import { sendCancellationEmail } from "@/lib/email";
import { getStripeServer } from "@/lib/stripe";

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
    cancelMode?: "issue_credit" | "coach_refund_stub";
    note?: string;
    date?: string;
    startTime?: string;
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

    const cancelMode = body.cancelMode || "issue_credit";

    if (cancelMode === "coach_refund_stub") {
      if (!access.isCoachOrAdmin) {
        return NextResponse.json(
          {
            error:
              "Forbidden: only the assigned coach or admin can issue a coach-cancellation refund.",
          },
          { status: 403 }
        );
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
            refund_application_fee: true,
          });
          stripeRefundId = refund.id;
          issuedLiveRefund = true;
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
        if (coach && isProCoach(coach)) {
          await sendCancellationEmail(updated || existing, coach, {
            isCoachRefund: true,
          });
        }
      } catch (err) {
        console.error("Cancellation email warning:", err);
      }
      return NextResponse.json({
        booking: updated,
        refundStubMessage: issuedLiveRefund
          ? "Coach cancellation recorded and full Stripe refund issued automatically."
          : "Coach cancellation recorded — full refund will process automatically once Stripe Connect is active.",
      });
    }

    // Default: Parent-initiated cancellation -> issue coach-specific lesson credit (no cash refund)
    let issuedCredit = null;
    if (!existing.creditIssuedId) {
      issuedCredit = await dbCreateLessonCredit({
        id: `crd_${Date.now().toString(36)}_${crypto
          .randomBytes(3)
          .toString("hex")}`,
        parentEmail: existing.contactEmail.trim().toLowerCase(),
        coachId: existing.coachId,
        amountCents: existing.priceCents,
        originalBookingId: existing.id,
        status: "available",
        createdAt: new Date().toISOString(),
        expiresAt: null,
      });
    }

    const updated = await dbUpdateBooking(existing.id, {
      status: "cancelled",
      paymentStatus: "cancelled",
      cancelledBy: "parent",
      creditIssuedId: existing.creditIssuedId || issuedCredit?.id || null,
      creditIssuedCents:
        existing.creditIssuedCents ?? issuedCredit?.amountCents ?? existing.priceCents,
    });
    try {
      const coach = await dbGetCoachById(existing.coachId);
      if (coach && isProCoach(coach)) {
        await sendCancellationEmail(updated || existing, coach, {
          creditAmountCents:
            updated?.creditIssuedCents ?? existing.priceCents,
        });
      }
    } catch (err) {
      console.error("Cancellation email warning:", err);
    }
    return NextResponse.json({ booking: updated, credit: issuedCredit });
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
    const nextEnd = addMinutes(nextStart, existing.durationMinutes || 60);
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

    const updated = await dbUpdateBooking(existing.id, {
      date: nextDate,
      startTime: nextStart,
      endTime: nextEnd,
      rescheduledFrom: {
        date: existing.date,
        startTime: existing.startTime,
        endTime: existing.endTime,
        updatedAt: new Date().toISOString(),
      },
    });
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
