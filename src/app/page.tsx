import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Compass,
  CreditCard,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { SKILL_CATEGORIES } from "@/lib/data";
import { formatCategoryStartingPrice } from "@/lib/pricing";
import { dbListAllServices } from "@/lib/supabaseDb";
import { HeroSearch } from "@/components/HeroSearch";
import { Reveal } from "@/components/Reveal";
import { PAYMENT_POLICY } from "@/lib/policies";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cheer Training, Coaches & Gyms | CheerSphere",
  description:
    "Find private cheer coaches, tumbling and stunting lessons, clinics, and gym floor space rentals with no booking fees for parents.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Cheer Training, Coaches & Gyms | CheerSphere",
    description:
      "Find private cheer coaches, tumbling and stunting lessons, clinics, and gym floor space rentals with no booking fees for parents.",
    url: "https://www.cheersphere.net/",
    type: "website",
  },
};

export default async function HomePage() {
  const services = await dbListAllServices();
  const quickActions = [
    {
      label: "Find Classes",
      sub: "Local gym classes",
      href: "/browse?type=Class%20%26%20Team",
      icon: Compass,
    },
    {
      label: "Find Lessons",
      sub: "1-on-1 privates",
      href: "/book",
      icon: CalendarCheck,
    },
    {
      label: "Find Clinics",
      sub: "Camps & open gyms",
      href: "/browse?type=Clinic%20%26%20Open%20Gym",
      icon: Sparkles,
    },
    {
      label: "Find Coaches",
      sub: "Browse & check times",
      href: "/coaches",
      icon: Users,
    },
  ];

  return (
    <div>
      {/* HERO SECTION — Clean, Uncluttered, Parent-Friendly */}
      <section className="relative overflow-hidden bg-brand-950 text-white">
        <div
          className="absolute inset-0 bg-cover bg-right opacity-100 brightness-110 contrast-[1.04]"
          style={{ backgroundImage: "url('/images/hero-gym.jpg')" }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(8,14,30,0.96) 0%, rgba(8,14,30,0.86) 36%, rgba(8,14,30,0.38) 62%, rgba(8,14,30,0.06) 100%)",
          }}
        />

        <div className="relative max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-5 sm:py-16 lg:py-24">
          <div className="max-w-3xl">
            <h1 className="font-display font-extrabold text-[26px] sm:text-5xl lg:text-6xl tracking-tight leading-[1.08]">
              Find cheer lessons, classes &amp; clinics{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-300 to-brand-400">
                near you.
              </span>
            </h1>

            <p className="mt-2 sm:mt-4 text-xs sm:text-lg text-slate-300 leading-snug sm:leading-relaxed max-w-2xl">
              Search local coaches, gyms, and clinics in one place — with no
              booking fees for parents.
            </p>

            {/* 4 Clean Action Buttons (Replaced listing counts!) */}
            <div className="mt-3.5 sm:mt-6 grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.label}
                    href={action.href}
                    className="group rounded-xl sm:rounded-2xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 hover:border-sky-300/60 px-3 py-2 sm:px-3.5 sm:py-3.5 transition-all flex flex-col items-start gap-0.5 sm:gap-1 shadow-sm"
                  >
                    <div className="flex items-center justify-between w-full">
                      <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300" />
                      <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-300 group-hover:text-white group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <span className="font-display font-bold text-sm sm:text-base text-white leading-tight mt-0.5">
                      {action.label}
                    </span>
                    <span className="text-[10px] sm:text-[11px] text-slate-300 leading-tight">
                      {action.sub}
                    </span>
                  </Link>
                );
              })}
            </div>

            <div className="mt-3.5 sm:mt-6">
              <HeroSearch />
            </div>

            {/* Trust Pillars (Centered & Clear Wording) */}
            <div className="mt-3.5 sm:mt-5 flex flex-wrap items-center justify-center sm:justify-start gap-x-4 sm:gap-x-5 gap-y-1.5 text-center text-[11px] sm:text-sm text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                {PAYMENT_POLICY.marketplaceTagline}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                Local Gyms &amp; College Clinics
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                Gym Floor Space Rentals
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* TRAIN BY SKILL — Compact 2x2 Grid on Mobile, 4-Col on Desktop */}
      <section className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-10 sm:py-16">
        <Reveal>
          <div className="flex items-end justify-between gap-4 mb-5 sm:mb-8">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
                Browse by Skill
              </p>
              <h2 className="font-display font-extrabold text-xl sm:text-3xl text-slate-900 mt-0.5 sm:mt-1">
                What are you training for?
              </h2>
            </div>
            <Link
              href="/browse"
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-brand-600 hover:text-brand-700 shrink-0"
            >
              Explore all
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            {SKILL_CATEGORIES.map((cat, idx) => {
              const fromLabel = formatCategoryStartingPrice(services, cat.name);
              const skillArtMap: Record<string, string> = {
                Tumbling: "/skills/tumbling.png",
                "Coed Stunting": "/skills/coed.png",
                "All-Girl & Group Stunting": "/skills/all-girl.png",
                "Flyer Training": "/skills/flyer.png",
                Jumps: "/skills/jumps.png",
              };
              const artSrc = skillArtMap[cat.name];
              return (
                <Reveal key={cat.name} delayMs={idx * 50}>
                  <Link
                    href={`/browse?category=${encodeURIComponent(cat.name)}`}
                    className="group relative overflow-hidden h-full bg-white rounded-2xl p-4 sm:p-6 border border-slate-200/90 shadow-card hover:shadow-elevated hover:-translate-y-0.5 hover:border-brand-300 transition-all flex flex-col justify-between"
                  >
                    {artSrc && (
                      <img
                        src={artSrc}
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none select-none absolute -bottom-1 right-1.5 sm:right-2.5 h-20 sm:h-28 w-auto max-w-[46%] object-contain object-bottom opacity-[0.13] group-hover:opacity-[0.22] group-hover:scale-105 transition-all duration-300"
                      />
                    )}
                    <div className="relative z-10">
                      <div className="flex items-center justify-between gap-1.5 mb-2 sm:mb-3">
                        <span className="text-[11px] sm:text-xs font-semibold text-brand-700 bg-brand-50 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full">
                          {fromLabel ?? "Browse category"}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-sm sm:text-lg text-slate-900 group-hover:text-brand-700 transition-colors leading-snug">
                        {cat.name}
                      </h3>
                      <p className="hidden sm:block mt-2 text-sm text-slate-600 leading-relaxed">
                        {cat.tagline}
                      </p>
                    </div>
                    <div className="relative z-10 mt-3 sm:mt-5 inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-brand-600 group-hover:translate-x-0.5 transition-transform">
                      Explore
                      <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  </Link>
                </Reveal>
              );
            })}
          </div>

          {/* Gym Space Rental Banner */}
          <div className="mt-5 sm:mt-8 bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base sm:text-lg text-slate-900">
                  Need a spring floor? Rent gym space.
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  Browse open cheer floor rentals for teams, clinics, and
                  private coaching — or list your gym&apos;s available space.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <Link
                href="/browse?type=Gym%20Rental"
                className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-semibold shadow-sm"
              >
                Browse Rentals
              </Link>
              <Link
                href="/account?role=gym"
                className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold"
              >
                List Space
              </Link>
            </div>
          </div>
        </Reveal>
      </section>

      {/* HOW IT WORKS */}
      <section className="bg-brand-950 text-white py-10 sm:py-16">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10">
          <Reveal>
            <div className="sm:text-center max-w-2xl sm:mx-auto mb-6 sm:mb-12">
              <p className="text-xs font-bold uppercase tracking-wider text-brand-400">
                How CheerSphere Works
              </p>
              <h2 className="font-display font-extrabold text-xl sm:text-3xl mt-1">
                From search to spring floor in 3 steps
              </h2>
            </div>

            <div className="space-y-3 md:space-y-0 md:grid md:grid-cols-3 md:gap-6">
              <div className="rounded-2xl bg-white/5 border border-white/10 p-4 md:p-6 flex md:block items-start gap-3.5">
                <div className="w-10 h-10 md:w-11 md:h-11 rounded-xl bg-brand-600/30 border border-brand-400/30 text-brand-300 flex items-center justify-center shrink-0 md:mb-4">
                  <CalendarCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base md:text-lg">
                    1. Search nearby coaches &amp; gyms
                  </h3>
                  <p className="mt-1 md:mt-2 text-xs md:text-sm text-slate-300 leading-relaxed">
                    Filter by skill, map location, private lessons, classes, or
                    gym floor rentals.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-white/5 border border-white/10 p-4 md:p-6 flex md:block items-start gap-3.5">
                <div className="w-10 h-10 md:w-11 md:h-11 rounded-xl bg-brand-600/30 border border-brand-400/30 text-brand-300 flex items-center justify-center shrink-0 md:mb-4">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base md:text-lg">
                    2. Book with no booking fees
                  </h3>
                  <p className="mt-1 md:mt-2 text-xs md:text-sm text-slate-300 leading-relaxed">
                    Reserve your time slot with zero booking fees for parents —
                    pay online (card or Apple Pay where available) or directly
                    to your coach, or sign up on the gym&apos;s website.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-white/5 border border-white/10 p-4 md:p-6 flex md:block items-start gap-3.5">
                <div className="w-10 h-10 md:w-11 md:h-11 rounded-xl bg-brand-600/30 border border-brand-400/30 text-brand-300 flex items-center justify-center shrink-0 md:mb-4">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base md:text-lg">
                    3. Show up &amp; train
                  </h3>
                  <p className="mt-1 md:mt-2 text-xs md:text-sm text-slate-300 leading-relaxed">
                    Save to your calendar and manage reservations from your free
                    CheerSphere account.
                  </p>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* OPEN MARKETPLACE ACCOUNT CTA */}
      <section className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-10 sm:py-14">
        <Reveal>
          <div className="bg-gradient-to-br from-brand-50 to-white rounded-3xl border border-brand-200/80 p-6 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-xl">
              <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
                Built for Everyone in Cheer
              </p>
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 mt-1">
                Create a free Parent, Coach, or Gym account
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Parents save athlete profiles and bookings. Coaches manage open
                lesson slots anywhere. Gyms sync their catalog and rent out open
                spring floor space.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/account"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm"
              >
                <UserPlus className="w-4 h-4" />
                Create Free Account
              </Link>
              <Link
                href="/browse?view=map"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-sm font-semibold"
              >
                Open Map View
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
