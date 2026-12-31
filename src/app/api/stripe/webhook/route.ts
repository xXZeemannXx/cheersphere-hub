import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import {
  dbGetBookingById,
  dbGetCoachById,
  dbGetLocationById,
  dbListBookings,
  dbListCoaches,
  dbUpdateBooking,
  dbUpdateCoach,
} from "@/lib/supabaseDb";
import { getStripeServer, getStripeWebhookSecrets } from "@/lib/stripe";
import { sendBookingEmails } from "@/lib/email";
import { sendBookingPushNotifications } from "@/lib/push";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const stripe = getStripeServer();
  const webhookSecrets = getStripeWebhookSecrets();
  if (!stripe || webhookSecrets.length === 0) {
    return NextResponse.json(
      { error: "Stripe webhook is not configured yet." },
      { status: 503 }
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature header." },
      { status: 400 }
    );
  }

  const rawBody = await request.text();
  let event: Stripe.Event | null = null;
  let lastErr: unknown = null;
  for (const secret of webhookSecrets) {
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, secret);
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!event) {
    console.error("Stripe webhook signature verification failed:", lastErr);
    return NextResponse.json(
      { error: "Invalid Stripe webhook signature." },
      { status: 400 }
    );
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.metadata?.bookingId) {
          const booking = await dbGetBookingById(session.metadata.bookingId);
          if (booking) {
            const wasAlreadyPaidOnline =
              booking.paymentStatus === "paid" && !booking.paidDirectly;
            const paymentIntentId =
              typeof session.payment_intent === "string"
                ? session.payment_intent
                : session.payment_intent?.id;
            const updated = await dbUpdateBooking(booking.id, {
              paymentStatus: "paid",
              paidDirectly: false,
              stripeSessionId: session.id,
              ...(paymentIntentId
                ? { stripePaymentIntentId: paymentIntentId }
                : {}),
            });
            if (!wasAlreadyPaidOnline) {
              try {
                const [coach, location] = await Promise.all([
                  dbGetCoachById(booking.coachId),
                  dbGetLocationById(booking.locationId),
                ]);
                if (coach) {
                  const finalBooking = updated || {
                    ...booking,
                    paymentStatus: "paid" as const,
                    paidDirectly: false,
                  };
                  await sendBookingEmails(finalBooking, coach, location);
                  await sendBookingPushNotifications(finalBooking, coach);
                }
              } catch (err) {
                console.error(
                  "Post-payment confirmation email warning:",
                  err
                );
              }
            }
          }
        } else if (
          session.metadata?.type === "coach_pro_subscription" &&
          session.metadata?.coachId
        ) {
          const customerId =
            typeof session.customer === "string"
              ? session.customer
              : session.customer?.id;
          await dbUpdateCoach(session.metadata.coachId, {
            plan_tier: "pro",
            ...(customerId ? { stripe_customer_id: customerId } : {}),
          });
        }
        break;
      }

      case "account.updated": {
        const account = event.data.object as Stripe.Account;
        const coaches = await dbListCoaches();
        const coach = coaches.find(
          (c) =>
            c.stripe_account_id === account.id ||
            (account.metadata?.coachId && c.id === account.metadata.coachId)
        );
        if (coach) {
          await dbUpdateCoach(coach.id, {
            stripe_account_id: account.id,
            stripe_charges_enabled: Boolean(account.charges_enabled),
            stripe_payouts_enabled: Boolean(account.payouts_enabled),
          });
        }
        break;
      }

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        const customerId =
          typeof subscription.customer === "string"
            ? subscription.customer
            : subscription.customer?.id;
        const coaches = await dbListCoaches();
        const coach = coaches.find(
          (c) =>
            (customerId && c.stripe_customer_id === customerId) ||
            (subscription.metadata?.coachId &&
              c.id === subscription.metadata.coachId)
        );
        if (coach) {
          const isActive =
            event.type !== "customer.subscription.deleted" &&
            (subscription.status === "active" ||
              subscription.status === "trialing");
          await dbUpdateCoach(coach.id, {
            plan_tier: isActive ? "pro" : "free",
            ...(customerId ? { stripe_customer_id: customerId } : {}),
          });
        }
        break;
      }

      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge;
        const paymentIntentId =
          typeof charge.payment_intent === "string"
            ? charge.payment_intent
            : charge.payment_intent?.id;
        if (paymentIntentId) {
          const bookings = await dbListBookings();
          const booking = bookings.find(
            (b) => b.stripePaymentIntentId === paymentIntentId
          );
          if (booking && booking.paymentStatus !== "refunded") {
            await dbUpdateBooking(booking.id, { paymentStatus: "refunded" });
          }
        }
        break;
      }

      default:
        break;
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error(`Stripe webhook handler error (${event.type}):`, err);
    return NextResponse.json(
      { error: "Webhook processing failed." },
      { status: 500 }
    );
  }
}
