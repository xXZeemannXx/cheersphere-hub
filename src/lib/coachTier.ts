import { Coach, CoachNotificationSettings } from "./types";

export const PILOT_PRO_COACH_NAMES = new Set([
  "zach lemunyon",
  "antonella rinaldo",
  "theodore barr",
]);

export const DEFAULT_NOTIFICATION_SETTINGS: CoachNotificationSettings = {
  bookingConfirmation: true,
  coachAlert: true,
  cancellation: true,
  reminder24h: true,
  dailyScheduleDigest: true,
};

/**
 * Shared client + server check for CheerSphere Pro access.
 * Returns true if the coach is on a paid Pro plan or granted a pilot override.
 */
export function isProCoach(
  coach?: Pick<Coach, "plan_tier" | "pro_override"> | null
): boolean {
  return Boolean(
    coach && (coach.plan_tier === "pro" || coach.pro_override === true)
  );
}

export type StripeConnectStatus =
  | "not_connected"
  | "action_required"
  | "active";

export function getStripeConnectStatus(
  coach?: Pick<
    Coach,
    "stripe_account_id" | "stripe_charges_enabled" | "stripe_payouts_enabled"
  > | null
): StripeConnectStatus {
  if (!coach?.stripe_account_id) return "not_connected";
  if (coach.stripe_charges_enabled && coach.stripe_payouts_enabled) {
    return "active";
  }
  return "action_required";
}

export interface NetPayoutBreakdown {
  grossCents: number;
  stripeFeeCents: number;
  platformFeeCents: number;
  netCents: number;
}

/**
 * Live payout estimator:
 * - Stripe processing fee: 2.9% + $0.30
 * - CheerSphere booking fee: 1.5%
 * Example: $100.00 -> $3.20 Stripe + $1.50 CheerSphere -> $95.30 net
 */
export function calculateNetPayout(grossDollars: number): NetPayoutBreakdown {
  const gross =
    Number.isFinite(grossDollars) && grossDollars > 0 ? grossDollars : 0;
  const grossCents = Math.round(gross * 100);
  if (grossCents === 0) {
    return {
      grossCents: 0,
      stripeFeeCents: 0,
      platformFeeCents: 0,
      netCents: 0,
    };
  }
  const stripeFeeCents = Math.round(grossCents * 0.029) + 30;
  const platformFeeCents = Math.round(grossCents * 0.015);
  const netCents = Math.max(0, grossCents - stripeFeeCents - platformFeeCents);
  return {
    grossCents,
    stripeFeeCents,
    platformFeeCents,
    netCents,
  };
}

/**
 * Pre-filled mailto inquiry link for Free coaches requesting Pro Beta access.
 */
export function buildProEarlyAccessMailto(
  coachName: string,
  coachEmail: string
): string {
  const safeName = coachName.trim() || "Coach";
  const safeEmail = coachEmail.trim() || "(not set)";
  const subject = `CheerSphere Pro Early Access Inquiry - ${safeName}`;
  const body = [
    "Hi Zach,",
    "",
    "I'd love to request early access to the CheerSphere Pro Beta.",
    "",
    `Coach Name: ${safeName}`,
    `Profile Email: ${safeEmail}`,
    "",
    "Thanks!",
    safeName,
  ].join("\n");

  return `mailto:zachjlemunyon@gmail.com?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
}
