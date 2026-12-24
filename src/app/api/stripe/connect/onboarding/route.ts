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
        { error: "Forbidden: you can only set up payouts for your own coach profile." },
        { status: 403 }
      );
    }

    if (!isProCoach(coach)) {
      return NextResponse.json(
        { error: "Stripe Connect payouts require CheerSphere Pro." },
        { status: 403 }
      );
    }

    const stripe = getStripeServer();
    if (!stripe) {
      return NextResponse.json({
        ok: true,
        stub: true,
        status: "coming_soon",
        message: "Stripe Connect coming soon — pilot setup in progress.",
      });
    }

    let accountId = coach.stripe_account_id || null;
    if (!accountId) {
      const account = await stripe.accounts.create({
        type: "express",
        country: "US",
        email: coach.email || undefined,
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        business_type: "individual",
        metadata: { coachId: coach.id, coachSlug: coach.slug },
      });
      accountId = account.id;
      await dbUpdateCoach(coach.id, {
        stripe_account_id: account.id,
        stripe_charges_enabled: Boolean(account.charges_enabled),
        stripe_payouts_enabled: Boolean(account.payouts_enabled),
      });
    }

    if (coach.stripe_charges_enabled && coach.stripe_payouts_enabled) {
      const loginLink = await stripe.accounts.createLoginLink(accountId);
      return NextResponse.json({
        ok: true,
        stub: false,
        mode: "dashboard",
        url: loginLink.url,
      });
    }

    const baseUrl = getAppBaseUrl(request);
    const link = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${baseUrl}/dashboard?view=coach&stripe_connect=refresh`,
      return_url: `${baseUrl}/dashboard?view=coach&stripe_connect=return`,
      type: "account_onboarding",
    });

    return NextResponse.json({
      ok: true,
      stub: false,
      mode: "onboarding",
      url: link.url,
    });
  } catch (err) {
    console.error("Stripe Connect onboarding stub error:", err);
    return NextResponse.json(
      { error: "Unable to start Stripe Connect setup." },
      { status: 500 }
    );
  }
}
