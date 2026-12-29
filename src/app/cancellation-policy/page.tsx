import Link from "next/link";
import { CANCELLATION_POLICY, PAYMENT_POLICY } from "@/lib/policies";

export const metadata = {
  title: "Cancellation Policy | CheerSphere",
  description:
    "CheerSphere's unified cancellation policy for all bookings, refund fee rules, instant booking terms, and Coach Pro subscription cancellation instructions.",
  alternates: { canonical: "/cancellation-policy" },
  openGraph: {
    title: "Cancellation Policy | CheerSphere",
    description:
      "CheerSphere's unified cancellation policy for all bookings, refund fee rules, instant booking terms, and Coach Pro subscription cancellation instructions.",
    url: "https://www.cheersphere.net/cancellation-policy",
    type: "website",
  },
};

export default function CancellationPolicyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-8 sm:py-12">
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-card p-6 sm:p-10 space-y-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
            Legal &amp; Booking Policies
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 mt-1">
            Cancellation Policy
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Effective Date: December 24, 2026 · CheerSphere LLC
          </p>
        </div>

        <div className="rounded-2xl bg-brand-50/70 border border-brand-200 p-4 sm:p-5 text-sm text-brand-950 leading-relaxed">
          <p className="font-bold">{CANCELLATION_POLICY.headline}</p>
          <p className="mt-1 text-xs sm:text-sm text-brand-900">
            {CANCELLATION_POLICY.shortSummary}
          </p>
        </div>

        <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              1. Parent Cancellations &amp; No-Shows
            </h2>
            <p>{CANCELLATION_POLICY.parentRule}</p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              2. Coach Cancellations, Unable-to-Occur Lessons &amp; Required Refunds
            </h2>
            <p>{CANCELLATION_POLICY.coachRule}</p>
            <p>
              <strong className="text-slate-900">Refund fee rule:</strong>{" "}
              {PAYMENT_POLICY.refundFeeRule}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              3. Instant Booking, Parent Fees &amp; Minimum Notice
            </h2>
            <p>{PAYMENT_POLICY.instantBookingRule}</p>
            <p>{PAYMENT_POLICY.parentFeeClarification}</p>
            <p>
              Before confirming any booking, parents and guardians must
              acknowledge this cancellation policy. The exact acceptance
              timestamp is recorded with the reservation for transparency.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              4. Coach Pro Monthly Subscriptions ($10 USD/month)
            </h2>
            <p>
              Basic scheduling and accepting payments are free for all coaches.
              Coaches subscribed to the optional CheerSphere Pro plan (
              <strong className="text-slate-900">$10 USD/month</strong> for
              automated emails and Apple/Google calendar sync) may cancel,
              pause, or update their payment method anytime through the{" "}
              <strong className="text-slate-900">Stripe Customer Portal</strong>{" "}
              inside <strong>Coach Hub → Notifications &amp; Billing</strong>.
              Cancellations take effect at the end of the current monthly
              billing period.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              5. Questions or Disputes
            </h2>
            <p>
              Email{" "}
              <a
                href="mailto:cheerspheresupport@gmail.com"
                className="text-brand-600 font-semibold hover:underline"
              >
                cheerspheresupport@gmail.com
              </a>{" "}
              for support (no support phone number at this time).
            </p>
            <p className="text-xs text-slate-500">
              CheerSphere LLC · New Jersey
            </p>
          </section>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/terms"
              className="font-semibold text-brand-600 hover:underline"
            >
              Terms of Service →
            </Link>
            <Link
              href="/privacy"
              className="font-semibold text-brand-600 hover:underline"
            >
              Privacy Policy →
            </Link>
          </div>
          <Link href="/" className="text-slate-500 hover:text-slate-800">
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
