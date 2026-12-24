import Link from "next/link";

export const metadata = {
  title: "Terms of Service | CheerSphere",
  description:
    "Terms of Service, marketplace disclaimer, Coach Pro subscription terms, and independent coach/gym policies for CheerSphere LLC.",
};

export default function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-8 sm:py-12">
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-card p-6 sm:p-10 space-y-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
            Legal &amp; Marketplace Policies
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 mt-1">
            Terms of Service
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Effective Date: December 23, 2026 · CheerSphere LLC
          </p>
        </div>

        <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              1. Marketplace Software Disclaimer
            </h2>
            <p>
              CheerSphere LLC (&ldquo;CheerSphere&rdquo;) operates an online
              discovery and booking software platform connecting athletes and
              families with independent cheerleading coaches, training
              facilities, and third-party gym booking portals.{" "}
              <strong className="text-slate-900">
                CheerSphere is not an employer, gym operator, or event sponsor,
                and is not responsible for in-person supervision, coaching
                instruction, facility safety, or injuries.
              </strong>
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              2. Parent &amp; Guardian Account Requirement (18+)
            </h2>
            <p>
              Cheerleading, tumbling, stunting, jumps, and acro involve inherent
              physical risks.{" "}
              <strong className="text-slate-900">
                Parents or legal guardians aged 18 or older must create accounts
                and book lessons on behalf of minor athletes.
              </strong>{" "}
              Required gym or coach liability waivers must be completed before
              participating in any in-person session.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              3. Independent Coaches &amp; Third-Party Gyms
            </h2>
            <p>
              Each coach listed on CheerSphere is an independent service
              provider solely responsible for their certifications, coaching
              methods, safety practices, scheduling, and pricing. External links
              to third-party gym portals (such as Acuity, iClassPro, Jackrabbit,
              or GoMotion) direct you to third-party sites governed by their own
              terms and privacy policies.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              4. Payments, Coach Pro Subscriptions &amp; Platform Fees
            </h2>
            <p>
              Basic scheduling and accepting payments are free for coaches. For
              direct-pay bookings, families settle payment directly with the
              coach (e.g., Venmo, Zelle, or cash). When online card or Apple Pay
              checkout is enabled for a coach, bookings confirm instantly with
              full payment upfront and payment processing and coach payouts are
              powered by <strong className="text-slate-900">Stripe</strong>.
              Coaches set their own minimum booking notice.
            </p>
            <ul className="list-disc list-inside space-y-1.5 pl-1">
              <li>
                <strong className="text-slate-900">
                  Coach Pro Subscription:
                </strong>{" "}
                Optional Pro tools (automated booking emails and Apple/Google
                calendar sync) are billed at{" "}
                <strong className="text-slate-900">$10 USD/month</strong>{" "}
                (unless granted complimentary Pro access by CheerSphere) and may
                be cancelled anytime via the Stripe Customer Portal.
              </li>
              <li>
                <strong className="text-slate-900">
                  Online Booking Fees &amp; Refunds:
                </strong>{" "}
                On online Stripe bookings, the coach pays standard Stripe
                processing fees (2.9% + $0.30) and CheerSphere&apos;s{" "}
                <strong className="text-slate-900">1.5% booking fee</strong>.
                If a refund is issued, CheerSphere refunds its 1.5% fee on the
                amount refunded; the coach covers the original Stripe processing
                fee.
              </li>
              <li>
                <strong className="text-slate-900">
                  Stripe Data Sharing:
                </strong>{" "}
                By using online checkout or Coach Pro payouts, you authorize
                CheerSphere to share necessary transaction, identity, and
                payout data with Stripe in accordance with Stripe&apos;s
                Services Agreement and Privacy Policy.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              5. Cancellations &amp; Refunds
            </h2>
            <p>
              There are{" "}
              <strong className="text-slate-900">no refunds or credits</strong>{" "}
              when a parent cancels or does not show up. If the coach cancels,
              the lesson cannot take place, or a refund is otherwise required,
              we will refund the booking (coaches may agree to reschedule
              instead). See our full{" "}
              <Link
                href="/cancellation-policy"
                className="text-brand-600 font-semibold hover:underline"
              >
                Cancellation Policy
              </Link>{" "}
              for details.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              6. Contact &amp; Business Information
            </h2>
            <p>
              Questions about these Terms? Email{" "}
              <a
                href="mailto:cheerspheresupport@gmail.com"
                className="text-brand-600 font-semibold hover:underline"
              >
                cheerspheresupport@gmail.com
              </a>{" "}
              (email support only — no phone support line at this time).
            </p>
            <p className="text-xs text-slate-500">
              CheerSphere LLC · New Jersey
            </p>
          </section>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/privacy"
              className="font-semibold text-brand-600 hover:underline"
            >
              Privacy Policy →
            </Link>
            <Link
              href="/cancellation-policy"
              className="font-semibold text-brand-600 hover:underline"
            >
              Cancellation Policy →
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
