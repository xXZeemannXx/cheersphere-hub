"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  CreditCard,
  Lock,
  Sparkles,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import { Coach, Service } from "@/lib/types";
import { formatPrice } from "@/lib/data";
import {
  buildProEarlyAccessMailto,
  calculateNetPayout,
  getStripeConnectStatus,
} from "@/lib/coachTier";

function formatExactUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function ProEarlyAccessBanner({
  coachName,
  coachEmail,
  title = "CheerSphere Pro — $10/month",
  description = "Upgrade to CheerSphere Pro ($10/month) for automated parent & coach booking emails, 24-hour reminders, custom Reply-To, and 2-way Apple & Google Calendar sync. Basic scheduling and accepting payments are always free.",
  compact = false,
}: {
  coachName: string;
  coachEmail: string;
  title?: string;
  description?: string;
  compact?: boolean;
}) {
  const mailtoHref = buildProEarlyAccessMailto(coachName, coachEmail);
  return (
    <div
      className={`rounded-2xl border border-brand-200/90 bg-gradient-to-br from-brand-50 via-white to-sky-50/70 shadow-card ${
        compact ? "p-4 sm:p-5" : "p-5 sm:p-6"
      } flex flex-col md:flex-row md:items-center justify-between gap-4`}
    >
      <div className="space-y-1 min-w-0">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-100 text-brand-800 text-[11px] font-bold">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          {title}
        </span>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
          {description}
        </p>
      </div>
      <a
        href={mailtoHref}
        className="w-full md:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-sm transition-colors shrink-0 whitespace-nowrap"
      >
        Request Pro Early Access
        <ArrowRight className="w-4 h-4 shrink-0" />
      </a>
    </div>
  );
}

export function ProLockedSection({
  title,
  description,
  features,
  coachName,
  coachEmail,
}: {
  title: string;
  description: string;
  features: string[];
  coachName: string;
  coachEmail: string;
}) {
  const mailtoHref = buildProEarlyAccessMailto(coachName, coachEmail);
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 sm:p-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="w-11 h-11 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
          <Lock className="w-5 h-5 text-slate-500" />
        </div>
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display font-bold text-lg text-slate-900">
              {title}
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-[11px] font-bold">
              Pro Beta
            </span>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
            {description}
          </p>
        </div>
      </div>

      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {features.map((feat) => (
          <li
            key={feat}
            className="flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 text-xs sm:text-sm text-slate-700"
          >
            <Check className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
            <span>{feat}</span>
          </li>
        ))}
      </ul>

      <div className="pt-1">
        <a
          href={mailtoHref}
          className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-sm transition-colors"
        >
          Request Pro Early Access
          <ArrowRight className="w-4 h-4 shrink-0" />
        </a>
      </div>
    </div>
  );
}

export function StripeConnectStatusCard({
  coach,
  onTriggerOnboarding,
  loading,
  toastMsg,
  errorMsg,
}: {
  coach: Coach;
  onTriggerOnboarding: () => void;
  loading: boolean;
  toastMsg: string | null;
  errorMsg?: string | null;
}) {
  const status = getStripeConnectStatus(coach);

  const badgeConfig =
    status === "active"
      ? {
          label: "Active",
          className:
            "bg-emerald-50 text-emerald-700 border-emerald-200",
          icon: <CheckCircle2 className="w-3.5 h-3.5" />,
          summary:
            "Your Stripe Connect account is live. Online card and Apple Pay bookings deposit directly to your bank account.",
        }
      : status === "action_required"
      ? {
          label: "Action Required",
          className: "bg-amber-50 text-amber-800 border-amber-200",
          icon: <AlertCircle className="w-3.5 h-3.5" />,
          summary:
            "Finish verifying your payout details in Stripe so charges and bank payouts can be enabled.",
        }
      : {
          label: "Not Connected",
          className: "bg-slate-100 text-slate-700 border-slate-200",
          icon: <CreditCard className="w-3.5 h-3.5" />,
          summary:
            "Connect Stripe once to accept cards & Apple Pay online and receive automatic payouts straight to your bank.",
        };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6 flex flex-col justify-between gap-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-brand-600 shrink-0" />
            <h2 className="font-display font-bold text-base text-slate-900">
              Stripe Connect Payouts
            </h2>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold ${badgeConfig.className}`}
          >
            {badgeConfig.icon}
            {badgeConfig.label}
          </span>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          {badgeConfig.summary}
        </p>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Online Charges
            </p>
            <p className="text-xs font-bold text-slate-900 mt-0.5">
              {coach.stripe_charges_enabled ? "Enabled" : "Not enabled"}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Bank Payouts
            </p>
            <p className="text-xs font-bold text-slate-900 mt-0.5">
              {coach.stripe_payouts_enabled ? "Enabled" : "Not enabled"}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2.5 pt-1">
        <button
          type="button"
          onClick={onTriggerOnboarding}
          disabled={loading}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-sm disabled:opacity-70 transition-colors"
        >
          {loading ? (
            <>
              <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              Connecting...
            </>
          ) : status === "active" ? (
            <>
              Open Stripe Dashboard
              <ExternalLink className="w-4 h-4 shrink-0" />
            </>
          ) : (
            <>
              Set Up Payouts (Stripe)
              <ArrowRight className="w-4 h-4 shrink-0" />
            </>
          )}
        </button>

        {toastMsg && (
          <p className="text-xs font-semibold text-brand-900 bg-brand-50 border border-brand-200 px-3 py-2.5 rounded-xl">
            {toastMsg}
          </p>
        )}
        {errorMsg && (
          <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-2.5 rounded-xl">
            {errorMsg}
          </p>
        )}
      </div>
    </div>
  );
}

export function NetPayoutCalculator({ services }: { services: Service[] }) {
  const rateChips = Array.from(
    new Map(
      services.flatMap((svc) =>
        svc.options.map((opt) => [
          opt.priceCents,
          {
            key: `${svc.id}_${opt.id}`,
            label: `${svc.title.split(" ").slice(0, 2).join(" ")} (${opt.durationMinutes}m)`,
            dollars: Math.round(opt.priceCents) / 100,
          },
        ])
      )
    ).values()
  ).slice(0, 4);

  const defaultRate = rateChips[0]?.dollars ?? 100;
  const [rateInput, setRateInput] = useState<string>(defaultRate.toFixed(2));

  useEffect(() => {
    setRateInput((rateChips[0]?.dollars ?? 100).toFixed(2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rateChips[0]?.dollars]);

  const parsedRate = Number(rateInput);
  const breakdown = calculateNetPayout(Number.isFinite(parsedRate) ? parsedRate : 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6 space-y-4">
      <div className="flex items-center gap-2">
        <Calculator className="w-4 h-4 text-brand-600 shrink-0" />
        <h2 className="font-display font-bold text-base text-slate-900">
          Net Payout Calculator
        </h2>
      </div>

      <div className="space-y-2.5">
        <label
          htmlFor="payout-calc-rate"
          className="block text-xs font-semibold text-slate-700"
        >
          Preview lesson rate (USD)
        </label>
        <div className="relative">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
            $
          </span>
          <input
            id="payout-calc-rate"
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            value={rateInput}
            onChange={(e) => setRateInput(e.target.value)}
            className="w-full min-h-[44px] pl-7 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        {rateChips.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {rateChips.map((chip) => {
              const selected =
                Math.abs((Number.isFinite(parsedRate) ? parsedRate : 0) - chip.dollars) < 0.005;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setRateInput(chip.dollars.toFixed(2))}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    selected
                      ? "bg-brand-50 border-brand-400 text-brand-800"
                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {formatPrice(Math.round(chip.dollars * 100))} · {chip.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Stacked vertically on mobile (<768px), crisp ledger rows everywhere */}
      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5 text-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-0.5">
          <span className="text-xs font-medium text-slate-600">
            Gross lesson rate
          </span>
          <span className="font-bold text-slate-900 tabular-nums">
            {formatExactUsd(breakdown.grossCents)}
          </span>
        </div>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-0.5">
          <span className="text-xs font-medium text-slate-600">
            Stripe processing fee (2.9% + $0.30)
          </span>
          <span className="font-semibold text-slate-600 tabular-nums">
            −{formatExactUsd(breakdown.stripeFeeCents)}
          </span>
        </div>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-0.5">
          <span className="text-xs font-medium text-slate-600">
            CheerSphere booking fee (1.5%)
          </span>
          <span className="font-semibold text-slate-600 tabular-nums">
            −{formatExactUsd(breakdown.platformFeeCents)}
          </span>
        </div>
        <div className="pt-2.5 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-1">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
            Net payout to you
          </span>
          <span className="font-display font-extrabold text-xl text-emerald-700 tabular-nums">
            {formatExactUsd(breakdown.netCents)}
          </span>
        </div>
      </div>

      <p className="text-[11px] text-slate-500">
        Direct Pay (Venmo, Zelle &amp; Cash) stays available as a fallback with
        no online processing fee.
      </p>
    </div>
  );
}

export function ProBillingCard({
  coach,
  onOpenBillingPortal,
  loading,
  toastMsg,
  errorMsg,
}: {
  coach: Coach;
  onOpenBillingPortal: () => void;
  loading: boolean;
  toastMsg: string | null;
  errorMsg?: string | null;
}) {
  const isComplimentary = coach.pro_override === true;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-bold text-base text-slate-900">
            Plan &amp; Billing
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Your CheerSphere Coach Hub subscription status
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
            isComplimentary
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-brand-50 text-brand-800 border-brand-200"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          {isComplimentary ? "Pro Pilot — Complimentary" : "Pro Plan ($10/month)"}
        </span>
      </div>

      {isComplimentary ? (
        <div className="space-y-3">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            You have complimentary Pro access — automated booking emails, 24-hour
            reminders, and Apple/Google Calendar sync are unlocked at no charge.
            Basic scheduling and accepting payments are always free.
          </p>
          <button
            type="button"
            disabled
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-400 text-sm font-bold cursor-not-allowed"
          >
            Manage Pro Subscription
          </button>
          <p className="text-[11px] text-slate-500">
            No card on file — subscription management is disabled while your
            complimentary pilot override is active.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Update your payment method, download invoices, or manage your Pro
            plan in the Stripe Customer Portal.
          </p>
          <button
            type="button"
            onClick={onOpenBillingPortal}
            disabled={loading}
            className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-sm disabled:opacity-70 transition-colors"
          >
            {loading ? "Opening Portal..." : "Manage Pro Subscription"}
          </button>
          {toastMsg && (
            <p className="text-xs font-semibold text-brand-900 bg-brand-50 border border-brand-200 px-3 py-2.5 rounded-xl">
              {toastMsg}
            </p>
          )}
          {errorMsg && (
            <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-2.5 rounded-xl">
              {errorMsg}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
