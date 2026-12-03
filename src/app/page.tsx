import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Compass,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { HeroSearch } from "@/components/HeroSearch";
import { Reveal } from "@/components/Reveal";

export const dynamic = "force-dynamic";

export default function HomePage() {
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

        <div className="relative max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-10 sm:py-16 lg:py-24">
          <div className="max-w-3xl">
            <h1 className="font-display font-extrabold text-3xl sm:text-5xl lg:text-6xl tracking-tight leading-[1.08]">
              Find cheer lessons, classes, and clinics —{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-300 to-brand-400">
                near you.
              </span>
            </h1>

            <p className="mt-3 sm:mt-4 text-sm sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
              Search local coaches, gyms, and clinics in one place — with no
              booking fees.
            </p>

            {/* 4 Clean Action Buttons (Replaced listing counts!) */}
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.label}
                    href={action.href}
                    className="group rounded-2xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 hover:border-sky-300/60 px-3.5 py-3 sm:py-3.5 transition-all flex flex-col items-start gap-1 shadow-sm"
                  >
                    <div className="flex items-center justify-between w-full">
                      <Icon className="w-4 h-4 text-sky-300" />
                      <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-white group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <span className="font-display font-bold text-sm sm:text-base text-white leading-tight mt-0.5">
                      {action.label}
                    </span>
                    <span className="text-[11px] text-slate-300 leading-tight">
                      {action.sub}
                    </span>
                  </Link>
                );
              })}
            </div>

            <div className="mt-5 sm:mt-6">
              <HeroSearch />
            </div>

            {/* Trust Pillars (Centered & Clear Wording) */}
            <div className="mt-5 flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-2 text-center text-xs sm:text-sm text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                No Booking Fees · Pay Your Coach Directly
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

      {/* CREATE ACCOUNT CTA */}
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
