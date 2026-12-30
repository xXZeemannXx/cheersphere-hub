import type { NextRequest } from "next/server";
import Stripe from "stripe";

let stripeClient: Stripe | null = null;

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

/**
 * Lazy server-side Stripe singleton.
 * Returns null when STRIPE_SECRET_KEY is not configured so routes stay in safe stub mode.
 */
export function getStripeServer(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) return null;
  if (!stripeClient) {
    stripeClient = new Stripe(secretKey);
  }
  return stripeClient;
}

export function getStripeWebhookSecret(): string | null {
  return process.env.STRIPE_WEBHOOK_SECRET?.trim() || null;
}

export function getStripeConnectWebhookSecret(): string | null {
  return process.env.STRIPE_CONNECT_WEBHOOK_SECRET?.trim() || null;
}

/**
 * Returns all configured webhook signing secrets so both the platform
 * "Your account" webhook and an optional "Connected accounts" webhook
 * can share /api/stripe/webhook cleanly.
 */
export function getStripeWebhookSecrets(): string[] {
  return [getStripeWebhookSecret(), getStripeConnectWebhookSecret()].filter(
    (s): s is string => Boolean(s)
  );
}

export function getStripeProPriceId(): string | null {
  return process.env.STRIPE_PRO_PRICE_ID?.trim() || null;
}

/**
 * Standard US Stripe card/Apple Pay processing fee: 2.9% + $0.30 (matches src/lib/coachTier.ts).
 */
export function calculateStripeProcessingFeeCents(amountCents: number): number {
  return amountCents > 0 ? Math.round(amountCents * 0.029) + 30 : 0;
}

/**
 * CheerSphere platform booking fee: 1.5% (matches src/lib/coachTier.ts).
 */
export function calculatePlatformFeeCents(amountCents: number): number {
  return amountCents > 0 ? Math.round(amountCents * 0.015) : 0;
}

/**
 * Total application_fee_amount for Stripe Connect Destination Charges:
 * Stripe processing fee (2.9% + $0.30) + CheerSphere booking fee (1.5%).
 * On Destination Charges, Stripe deducts card processing fees from the platform account,
 * so collecting both ensures the coach receives the exact calculator payout and
 * CheerSphere nets 1.5% after Stripe's fee.
 */
export function calculateDestinationApplicationFeeCents(
  amountCents: number
): number {
  if (amountCents <= 0) return 0;
  const total =
    calculateStripeProcessingFeeCents(amountCents) +
    calculatePlatformFeeCents(amountCents);
  return Math.min(amountCents, total);
}

export function getAppBaseUrl(request?: NextRequest): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  if (envUrl) return envUrl;
  const origin = request?.nextUrl?.origin?.trim().replace(/\/+$/, "");
  if (origin) return origin;
  return "https://www.cheersphere.net";
}
