import Link from "next/link";

export const metadata = {
  title: "Privacy Policy | CheerSphere",
  description:
    "How CheerSphere LLC collects, uses, and protects account, coach profile, and booking information.",
};

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-card p-6 sm:p-10 space-y-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
            Legal &amp; Data Protection
          </p>
          <h1 className="font-display font-extrabold text-3xl text-slate-900 mt-1">
            Privacy Policy
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Effective Date: December 1, 2026 · CheerSphere LLC
          </p>
        </div>

        <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              1. Information We Collect
            </h2>
            <p>
              When you create an account or reserve a lesson on CheerSphere, we
              collect only the information needed to operate the marketplace:
              your name, email address, account role (Parent/Athlete, Coach, or
              Gym Owner), city/state, and — when booking a lesson — athlete
              first name, age, skill level, parent/guardian contact info, and
              optional training notes. Coaches may also upload a profile photo,
              bio, schedule, and payment instructions.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              2. How We Use Your Information
            </h2>
            <p>
              We use your information to authenticate your account, display
              public coach profiles and gym listings, send booking confirmation
              emails to parents and booking alerts to coaches, power coach
              calendar feeds, and improve local search discovery. We never sell
              your personal information to third parties.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              3. Sharing With Coaches &amp; Service Providers
            </h2>
            <p>
              When you book a private lesson, your reservation details and
              contact info are shared with the specific coach you booked so they
              can coordinate your session. We rely on trusted infrastructure
              providers (Supabase for authentication/database, Vercel for
              hosting, and Resend for transactional emails) to securely process
              data.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              4. Children&apos;s Privacy
            </h2>
            <p>
              Reservations for athletes under 18 must be submitted and confirmed
              by a parent or legal guardian. We do not knowingly allow children
              under 13 to create standalone accounts without parental
              involvement.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              5. Your Choices &amp; Data Deletion
            </h2>
            <p>
              You may update your profile or request permanent deletion of your
              account and booking records at any time by emailing{" "}
              <a
                href="mailto:cheerspheresupport@gmail.com"
                className="text-brand-600 font-semibold hover:underline"
              >
                cheerspheresupport@gmail.com
              </a>
              .
            </p>
          </section>
        </div>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
          <Link
            href="/terms"
            className="font-semibold text-brand-600 hover:underline"
          >
            Read Terms of Service →
          </Link>
          <Link href="/" className="text-slate-500 hover:text-slate-800">
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
