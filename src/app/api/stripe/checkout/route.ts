import { NextRequest, NextResponse } from "next/server";
import {
  dbGetBookingById,
  dbGetCoachById,
  dbListCoaches,
  dbUpdateBooking,
  dbUpdateCoach,
} from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";
import {
  calculateDestinationApplicationFeeCents,
  calculatePlatformFeeCents,
  calculateStripeProcessingFeeCents,
  getAppBaseUrl,
  getStripeProPriceId,
  getStripeServer,
} from "@/lib/stripe";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      mode?: "payment" | "subscription";
      bookingId?: string;
      confirmationCode?: string;
      contactEmail?: string;
      coachId?: string;
    };

    const mode = body.mode === "subscription" ? "subscription" : "payment";
    const stripe = getStripeServer();
    if (!stripe) {
      return NextResponse.json({
        ok: true,
        stub: true,
        status: "coming_soon",
        message:
          mode === "subscription"
            ? "Stripe Pro checkout coming soon — pilot setup in progress."
            : "Online card & Apple Pay checkout coming soon — pay your coach directly for now.",
      });
    }

    const baseUrl = getAppBaseUrl(request);

    if (mode === "subscription") {
      const auth = await verifyRequestUser(request);
      if (!auth.ok) {
        return NextResponse.json({ error: auth.error }, { status: auth.status });
      }

      const targetId = body.coachId || auth.linkedCoachId || "";
      let coach = targetId ? await dbGetCoachById(targetId) : undefined;
      if (!coach) {
        const all = await dbListCoaches();
        coach = all.find(
          (c) => c.email.trim().toLowerCase() === auth.email.toLowerCase()
        );
      }

      if (!coach) {
        return NextResponse.json({ error: "Coach not found." }, { status: 404 });
      }

      const ownsCoach =
        auth.isAdmin ||
        auth.linkedCoachId === coach.id ||
        (coach.ownerUserId
          ? coach.ownerUserId === auth.userId
          : coach.email.trim().toLowerCase() === auth.email.toLowerCase());

      if (!ownsCoach) {
        return NextResponse.json(
          {
            error:
              "Forbidden: you can only manage a subscription for your own coach profile.",
          },
          { status: 403 }
        );
      }

      if (coach.pro_override === true) {
        return NextResponse.json({
          ok: true,
          stub: true,
          complimentary: true,
          message:
            "Pro Pilot — Complimentary access active. No paid subscription required.",
        });
      }

      const priceId = getStripeProPriceId();
      if (!priceId) {
        return NextResponse.json({
          ok: true,
          stub: true,
          status: "price_not_configured",
          message: "Stripe Pro subscription price is not configured yet.",
        });
      }

      let customerId = coach.stripe_customer_id || null;
      if (!customerId) {
        const customer = await stripe.customers.create({
          email: coach.email || auth.email,
          name: coach.name,
          metadata: { coachId: coach.id, coachSlug: coach.slug },
        });
        customerId = customer.id;
        await dbUpdateCoach(coach.id, { stripe_customer_id: customer.id });
      }

      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer: customerId,
        line_items: [{ price: priceId, quantity: 1 }],
        allow_promotion_codes: true,
        metadata: { type: "coach_pro_subscription", coachId: coach.id },
        subscription_data: {
          metadata: { type: "coach_pro_subscription", coachId: coach.id },
        },
        success_url: `${baseUrl}/dashboard?view=coach&stripe_sub=success`,
        cancel_url: `${baseUrl}/dashboard?view=coach&stripe_sub=cancelled`,
      });

      return NextResponse.json({
        ok: true,
        stub: false,
        url: session.url,
        sessionId: session.id,
      });
    }

    // Branch B: Lesson Booking Destination Charge Checkout
    if (!body.bookingId) {
      return NextResponse.json(
        { error: "bookingId is required for lesson checkout." },
        { status: 400 }
      );
    }

    const booking = await dbGetBookingById(body.bookingId);
    if (!booking) {
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }

    const auth = await verifyRequestUser(request);
    let allowed = false;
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
      allowed = isCoachOrAdmin || isBookingParent;
    }

    if (!allowed) {
      const codeOk =
        Boolean(body.confirmationCode) &&
        body.confirmationCode!.trim().toUpperCase() ===
          booking.confirmationCode.trim().toUpperCase();
      const emailOk =
        Boolean(body.contactEmail) &&
        body.contactEmail!.trim().toLowerCase() ===
          booking.contactEmail.trim().toLowerCase();
      allowed = codeOk && emailOk;
    }

    if (!allowed) {
      return NextResponse.json(
        {
          error:
            "Forbidden: sign in with the booking email or provide your confirmation code and email.",
        },
        { status: 403 }
      );
    }

    const coach = await dbGetCoachById(booking.coachId);
    if (!coach) {
      return NextResponse.json({ error: "Coach not found." }, { status: 404 });
    }

    if (!coach.stripe_account_id || !coach.stripe_charges_enabled) {
      return NextResponse.json(
        {
          error:
            "This coach is not accepting online card payments yet. Please pay the coach directly.",
        },
        { status: 400 }
      );
    }

    const amountCents = Math.max(
      0,
      booking.priceCents - (booking.creditAppliedCents || 0)
    );
    if (amountCents === 0) {
      return NextResponse.json({
        ok: true,
        stub: false,
        alreadyCoveredByCredit: true,
        message: "Lesson fully covered by applied credit.",
      });
    }

    const stripeFeeCents = calculateStripeProcessingFeeCents(amountCents);
    const platformFeeCents = calculatePlatformFeeCents(amountCents);
    const applicationFeeCents =
      calculateDestinationApplicationFeeCents(amountCents);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: booking.contactEmail,
      line_items: [
        {
          price_data: {
            currency: "usd",
            unit_amount: amountCents,
            product_data: {
              name: `${booking.serviceTitle} with ${coach.name}`,
              description: `${booking.date} · ${booking.startTime}–${booking.endTime} at ${booking.locationName}`,
            },
          },
          quantity: 1,
        },
      ],
      payment_intent_data: {
        application_fee_amount: applicationFeeCents,
        transfer_data: { destination: coach.stripe_account_id },
        metadata: {
          type: "lesson_booking",
          bookingId: booking.id,
          coachId: coach.id,
          confirmationCode: booking.confirmationCode,
          stripeFeeCents: String(stripeFeeCents),
          platformFeeCents: String(platformFeeCents),
        },
      },
      metadata: {
        type: "lesson_booking",
        bookingId: booking.id,
        coachId: coach.id,
        confirmationCode: booking.confirmationCode,
      },
      success_url: `${baseUrl}/account?booking=${encodeURIComponent(
        booking.confirmationCode
      )}&stripe_checkout=success`,
      cancel_url: `${baseUrl}/account?booking=${encodeURIComponent(
        booking.confirmationCode
      )}&stripe_checkout=cancelled`,
    });

    await dbUpdateBooking(booking.id, { stripeSessionId: session.id });

    return NextResponse.json({
      ok: true,
      stub: false,
      url: session.url,
      sessionId: session.id,
    });
  } catch (err) {
    console.error("Stripe checkout error:", err);
    return NextResponse.json(
      { error: "Unable to create Stripe checkout session." },
      { status: 500 }
    );
  }
}
