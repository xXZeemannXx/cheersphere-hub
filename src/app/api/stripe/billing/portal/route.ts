import { NextRequest, NextResponse } from "next/server";
import { dbGetCoachById, dbListCoaches, dbUpdateCoach } from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";
import { isProCoach } from "@/lib/coachTier";
import { getAppBaseUrl, getStripeServer } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyRequestUser(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = (await request.json().catch(() => ({}))) as {
      coachId?: string;
    };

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
        { error: "Forbidden: you can only manage billing for your own coach profile." },
        { status: 403 }
      );
    }

    if (!isProCoach(coach)) {
      return NextResponse.json(
        { error: "Billing portal requires CheerSphere Pro." },
        { status: 403 }
      );
    }

    if (coach.pro_override === true) {
      return NextResponse.json({
        ok: true,
        stub: true,
        complimentary: true,
        message:
          "Pro Pilot — Complimentary access active. No paid subscription to manage.",
      });
    }

    const stripe = getStripeServer();
    if (!stripe) {
      return NextResponse.json({
        ok: true,
        stub: true,
        status: "coming_soon",
        message:
          "Stripe Billing Portal coming soon — subscription management is being wired up.",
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

    const baseUrl = getAppBaseUrl(request);
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${baseUrl}/dashboard?view=coach`,
    });

    return NextResponse.json({
      ok: true,
      stub: false,
      url: session.url,
    });
  } catch (err) {
    console.error("Stripe billing portal stub error:", err);
    return NextResponse.json(
      { error: "Unable to open Stripe billing portal." },
      { status: 500 }
    );
  }
}
