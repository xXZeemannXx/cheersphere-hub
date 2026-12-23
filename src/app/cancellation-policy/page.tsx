import Link from "next/link";

export const metadata = {
  title: "Cancellation & Credit Policy | CheerSphere",
  description:
    "CheerSphere's credit-only parent cancellation policy, coach cancellation refund guarantee, and Pro subscription cancellation instructions.",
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
            Cancellation &amp; Credit Policy
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Effective Date: December 23, 2026 · CheerSphere LLC
          </p>
        </div>

        <div className="rounded-2xl bg-brand-50/70 border border-brand-200 p-4 sm:p-5 text-sm text-brand-950 leading-relaxed">
          <p className="font-bold">Summary</p>
          <p className="mt-1 text-xs sm:text-sm text-brand-900">
            Parent-initiated cancellations are issued as a{" "}
            <strong>lesson credit with that specific coach</strong> (no cash
            refunds). If a <strong>coach cancels or does not show up</strong>,
            you are entitled to a <strong>full refund</strong>.
          </p>
        </div>

        <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              1. Parent-Initiated Cancellations (Lesson Credit Only)
            </h2>
            <p>
              When a parent or guardian cancels a confirmed private lesson or
              clinic registration,{" "}
              <strong className="text-slate-900">
                no cash refund is issued
              </strong>
              . Instead, the session amount is issued automatically as a{" "}
              <strong className="text-slate-900">lesson credit</strong> tied to
              your email address and that specific coach.
            </p>
            <p>
              Lesson credits are applied directly on future bookings with that
              same coach through{" "}
              <Link
                href="/book"
                className="text-brand-600 font-semibold hover:underline"
              >
                CheerSphere Booking
              </Link>{" "}
              — simply enter the same email address used for the original
              reservation and toggle &ldquo;Apply Lesson Credit&rdquo; before
              confirming. Credits are non-transferable between different
              coaches.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              2. Mandatory Exception: Coach Cancellations &amp; No-Shows
            </h2>
            <p>
              If an independent coach cancels a confirmed session or fails to
              appear for the scheduled lesson,{" "}
              <strong className="text-slate-900">
                the parent or guardian is entitled to a full refund
              </strong>{" "}
              of the lesson price paid. For direct-pay bookings, contact your
              coach directly; for online Stripe bookings, the refund is issued
              back to your original payment method.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              3. Pre-Checkout Policy Acknowledgment
            </h2>
            <p>
              Before confirming any lesson on CheerSphere, parents and guardians
              must acknowledge this credit-only cancellation policy. The exact
              timestamp of acceptance is stored with each reservation for mutual
              transparency and dispute protection.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              4. Coach Pro Monthly Subscriptions
            </h2>
            <p>
              Coaches subscribed to the CheerSphere Pro plan (
              <strong className="text-slate-900">$[Pro Price] USD/month</strong>
              ) may cancel, pause, or update their payment method anytime
              through the{" "}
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
              If you have a question about a lesson credit, coach cancellation,
              or Pro subscription, email{" "}
              <a
                href="mailto:support@cheersphere.net"
                className="text-brand-600 font-semibold hover:underline"
              >
                support@cheersphere.net
              </a>
              .
            </p>
            <p className="text-xs text-slate-500">
              CheerSphere LLC · [CheerSphere Business Address]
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
