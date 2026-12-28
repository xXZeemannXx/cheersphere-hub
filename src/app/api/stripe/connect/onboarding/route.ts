import { NextRequest, NextResponse } from "next/server";
import { dbGetCoachById, dbListCoaches, dbUpdateCoach } from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";
import { getAppBaseUrl, getStripeServer } from "@/lib/stripe";
import { Coach } from "@/lib/types";

export const dynamic = "force-dynamic";

type ResolvedCoachResult =
  | { ok: true; coach: Coach }
  | { ok: false; status: number; error: string };

async function resolveAuthorizedCoach(
  request: NextRequest,
  requestedCoachId?: string
): Promise<ResolvedCoachResult> {
  const auth = await verifyRequestUser(request);
  if (!auth.ok) {
    return { ok: false, status: auth.status, error: auth.error };
  }

  const targetId = requestedCoachId || auth.linkedCoachId || "";
  let coach = targetId ? await dbGetCoachById(targetId) : undefined;
  if (!coach) {
    const all = await dbListCoaches();
    coach = all.find(
      (c) => c.email.trim().toLowerCase() === auth.email.toLowerCase()
    );
  }

  if (!coach) {
    return { ok: false, status: 404, error: "Coach not found." };
  }

  const ownsCoach =
    auth.isAdmin ||
    auth.linkedCoachId === coach.id ||
    (coach.ownerUserId
      ? coach.ownerUserId === auth.userId
      : coach.email.trim().toLowerCase() === auth.email.toLowerCase());

  if (!ownsCoach) {
    return {
      ok: false,
      status: 403,
      error:
        "Forbidden: you can only manage payouts for your own coach profile.",
    };
  }

  return { ok: true, coach };
}

export async function GET(request: NextRequest) {
  try {
    const coachId =
      new URL(request.url).searchParams.get("coachId")?.trim() || undefined;
    const resolved = await resolveAuthorizedCoach(request, coachId);
    if (!resolved.ok) {
      return NextResponse.json(
        { error: resolved.error },
        { status: resolved.status }
      );
    }

    const { coach } = resolved;
    const stripe = getStripeServer();
    if (!stripe || !coach.stripe_account_id) {
      return NextResponse.json({
        ok: true,
        synced: false,
        stripe_account_id: coach.stripe_account_id || null,
        stripe_charges_enabled: Boolean(coach.stripe_charges_enabled),
        stripe_payouts_enabled: Boolean(coach.stripe_payouts_enabled),
      });
    }

    const account = await stripe.accounts.retrieve(coach.stripe_account_id);
    const chargesEnabled = Boolean(account.charges_enabled);
    const payoutsEnabled = Boolean(account.payouts_enabled);

    if (
      chargesEnabled !== Boolean(coach.stripe_charges_enabled) ||
      payoutsEnabled !== Boolean(coach.stripe_payouts_enabled)
    ) {
      await dbUpdateCoach(coach.id, {
        stripe_charges_enabled: chargesEnabled,
        stripe_payouts_enabled: payoutsEnabled,
      });
    }

    return NextResponse.json({
      ok: true,
      synced: true,
      stripe_account_id: account.id,
      stripe_charges_enabled: chargesEnabled,
      stripe_payouts_enabled: payoutsEnabled,
    });
  } catch (err) {
    console.error("Stripe Connect status sync error:", err);
    return NextResponse.json(
      { error: "Unable to sync Stripe Connect status." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      coachId?: string;
    };
    const resolved = await resolveAuthorizedCoach(request, body.coachId);
    if (!resolved.ok) {
      return NextResponse.json(
        { error: resolved.error },
        { status: resolved.status }
      );
    }

    const { coach } = resolved;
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
    let chargesEnabled = Boolean(coach.stripe_charges_enabled);
    let payoutsEnabled = Boolean(coach.stripe_payouts_enabled);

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
      chargesEnabled = Boolean(account.charges_enabled);
      payoutsEnabled = Boolean(account.payouts_enabled);
      await dbUpdateCoach(coach.id, {
        stripe_account_id: account.id,
        stripe_charges_enabled: chargesEnabled,
        stripe_payouts_enabled: payoutsEnabled,
      });
    } else {
      // Refresh live status from Stripe before choosing login link vs onboarding link
      const account = await stripe.accounts.retrieve(accountId);
      chargesEnabled = Boolean(account.charges_enabled);
      payoutsEnabled = Boolean(account.payouts_enabled);
      if (
        chargesEnabled !== Boolean(coach.stripe_charges_enabled) ||
        payoutsEnabled !== Boolean(coach.stripe_payouts_enabled)
      ) {
        await dbUpdateCoach(coach.id, {
          stripe_charges_enabled: chargesEnabled,
          stripe_payouts_enabled: payoutsEnabled,
        });
      }
    }

    if (chargesEnabled && payoutsEnabled) {
      const loginLink = await stripe.accounts.createLoginLink(accountId);
      return NextResponse.json({
        ok: true,
        stub: false,
        mode: "dashboard",
        url: loginLink.url,
      });
    }

    const baseUrl = getAppBaseUrl(request);
    const encodedCoachId = encodeURIComponent(coach.id);
    const link = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${baseUrl}/dashboard?view=coach&tab=payments&stripe_connect=refresh&coachId=${encodedCoachId}`,
      return_url: `${baseUrl}/dashboard?view=coach&tab=payments&stripe_connect=return&coachId=${encodedCoachId}`,
      type: "account_onboarding",
    });

    return NextResponse.json({
      ok: true,
      stub: false,
      mode: "onboarding",
      url: link.url,
    });
  } catch (err) {
    console.error("Stripe Connect onboarding error:", err);
    return NextResponse.json(
      { error: "Unable to start Stripe Connect setup." },
      { status: 500 }
    );
  }
}
