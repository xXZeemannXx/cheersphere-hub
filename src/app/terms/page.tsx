import Link from "next/link";

export const metadata = {
  title: "Terms of Service | CheerSphere",
  description:
    "Terms of Service, marketplace disclaimer, and independent coach/gym policies for CheerSphere LLC.",
};

export default function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 sm:px-8 py-12">
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-card p-6 sm:p-10 space-y-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
            Legal &amp; Marketplace Policies
          </p>
          <h1 className="font-display font-extrabold text-3xl text-slate-900 mt-1">
            Terms of Service
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Effective Date: December 1, 2026 · CheerSphere LLC
          </p>
        </div>

        <div className="space-y-5 text-sm text-slate-700 leading-relaxed">
          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              1. Marketplace &amp; Directory Role
            </h2>
            <p>
              CheerSphere LLC (&ldquo;CheerSphere&rdquo;) operates an online
              discovery and scheduling marketplace connecting athletes and
              parents/guardians with independent cheerleading coaches, training
              facilities, and third-party gym booking portals. CheerSphere does
              not employ coaches, operate training facilities, supervise in-person
              training, or guarantee specific athletic outcomes.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              2. Independent Coaches &amp; Third-Party Gyms
            </h2>
            <p>
              Each coach listed on CheerSphere is an independent service
              provider solely responsible for their certifications, coaching
              methods, safety practices, scheduling, cancellation policies, and
              pricing. Links to third-party gym portals (such as Acuity,
              iClassPro, Jackrabbit, or GoMotion) direct you to external websites
              governed by those gyms&apos; own terms and privacy policies.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              3. Direct-to-Coach Payments &amp; Cancellations
            </h2>
            <p>
              Unless expressly stated otherwise, reserving a private lesson on
              CheerSphere is free online and payment is settled directly between
              the parent/athlete and the coach (e.g., Venmo, Zelle, or cash).
              Cancellations, rescheduling, and no-show policies are set by each
              individual coach and displayed during booking and in confirmation
              emails. Coaches may flag unpaid or no-show reservations within
              their personal coach dashboard for future booking reminders.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              4. Minor Athletes, Guardian Consent &amp; Assumption of Risk
            </h2>
            <p>
              Cheerleading, tumbling, stunting, jumps, and acro involve inherent
              physical risks. For any athlete under 18 years of age, a parent or
              legal guardian must create or approve the reservation and complete
              any required facility or coach liability waivers prior to
              participating. By using CheerSphere, you agree that CheerSphere LLC
              is not liable for injuries, property damage, or disputes arising
              from in-person training sessions or facility rentals.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              5. Accounts &amp; Acceptable Use
            </h2>
            <p>
              You agree to provide accurate contact and profile information and
              not to misuse scheduling tools, spam coaches or gyms, or attempt
              unauthorized access to other users&apos; accounts. CheerSphere may
              suspend or remove accounts or listings that violate these terms.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display font-bold text-base text-slate-900">
              6. Contact
            </h2>
            <p>
              Questions about these Terms? Email{" "}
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
            href="/privacy"
            className="font-semibold text-brand-600 hover:underline"
          >
            Read Privacy Policy →
          </Link>
          <Link href="/" className="text-slate-500 hover:text-slate-800">
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
