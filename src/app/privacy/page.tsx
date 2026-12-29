import Link from "next/link";

export const metadata = {
  title: "Privacy Policy | CheerSphere",
  description:
    "How CheerSphere LLC collects, uses, and protects account, booking, and Stripe-processed payment information.",
  alternates: { canonical: "/privacy" },
  openGraph: {
    title: "Privacy Policy | CheerSphere",
    description:
      "How CheerSphere LLC collects, uses, and protects account, booking, and Stripe-processed payment information.",
    url: "https://www.cheersphere.net/privacy",
    type: "website",
  },
};

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-8 sm:py-12">
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-card p-6 sm:p-10 space-y-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
            Legal &amp; Data Protection
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 mt-1">
            Privacy Policy
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Effective Date: December 23, 2026 · CheerSphere LLC
          </p>
        </div>

        <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              1. Account &amp; Booking Data We Collect
            </h2>
            <p>
              When you create an account or reserve a lesson on CheerSphere, we
              collect the information needed to run the marketplace: your name,
              email address, phone number, account role (Parent/Guardian, Coach,
              or Gym Owner), city/state, and — when booking a lesson — athlete
              name, age, skill level, waiver/policy acceptance timestamps, and
              optional training notes. Coaches may
              also upload a profile photo, bio, schedule, and direct payment
              instructions.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              2. Payments &amp; Payouts Processed by Stripe
            </h2>
            <p>
              All online card payments, Apple Pay transactions, Coach Pro
              subscriptions, and coach bank payouts are{" "}
              <strong className="text-slate-900">
                processed directly by Stripe
              </strong>
              . CheerSphere does not collect, store, or have access to raw
              credit card numbers, CVVs, or bank account routing numbers. Stripe
              may collect identity verification and tax information from Pro
              coaches directly to comply with financial regulations.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              3. How We Use &amp; Share Your Information
            </h2>
            <p>
              We use your information to authenticate your account, show public
              coach profiles and gym listings, share booking details with the
              specific coach you reserve, send transactional booking
              confirmations/reminders, and improve
              local search discovery. We never sell your personal information.
            </p>
            <p>
              Trusted infrastructure providers that process data on our behalf
              include Supabase (auth &amp; database), Vercel (hosting), Resend
              (transactional email delivery), and Stripe (payment &amp; payout
              processing).
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              4. Minor Athletes &amp; Guardian Consent
            </h2>
            <p>
              Accounts and reservations for athletes under 18 must be created
              and submitted by a parent or legal guardian (18+). We do not
              knowingly allow children under 13 to create standalone accounts.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              5. Privacy Requests &amp; Data Deletion
            </h2>
            <p>
              To access, correct, or request deletion of your personal data or
              booking records, email{" "}
              <a
                href="mailto:cheerspheresupport@gmail.com"
                className="text-brand-600 font-semibold hover:underline"
              >
                cheerspheresupport@gmail.com
              </a>{" "}
              (email support only at this time).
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
