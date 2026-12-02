import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import {
  SERVICES,
  SKILL_CATEGORIES,
  formatPrice,
  getLowestPriceCents,
} from "@/lib/data";
import {
  dbListAllServices,
  dbListCoaches,
  dbListImportedListings,
} from "@/lib/supabaseDb";
import { HeroSearch } from "@/components/HeroSearch";
import { Reveal } from "@/components/Reveal";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [publishedExternal, liveCoaches, liveServices] = await Promise.all([
    dbListImportedListings(true),
    dbListCoaches(),
    dbListAllServices(),
  ]);

  const classesCount = publishedExternal.filter(
    (l) => l.offeringType === "Class & Team"
  ).length;
  const lessonsCount =
    liveServices.length +
    publishedExternal.filter((l) => l.offeringType === "Private Lesson").length;
  const clinicsCount = publishedExternal.filter(
    (l) => l.offeringType === "Clinic & Open Gym"
  ).length;
  const coachesCount = liveCoaches.length;

  const liveTallies = [
    { label: "Classes listed", count: classesCount, href: "/browse" },
    { label: "Lesson offerings", count: lessonsCount, href: "/browse" },
    {
      label: "Clinics & open gyms",
      count: clinicsCount,
      href: "/browse?type=Clinic%20%26%20Open%20Gym",
    },
    { label: "Coaches", count: coachesCount, href: "/coaches" },
  ];

  return (
    <div>
      {/* HERO SECTION */}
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

        <div className="relative max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-12 sm:py-20 lg:py-28">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-500/20 border border-brand-400/30 text-brand-200 text-xs font-semibold mb-5 sm:mb-6">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              All Cheer in One Place · Coaches, Gyms &amp; Floor Rentals
            </div>

            <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-6xl tracking-tight leading-[1.08]">
              Find your cheer coach, class, or gym —{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-300 to-brand-400">
                anywhere.
              </span>
            </h1>

            <p className="mt-4 sm:mt-5 text-base sm:text-xl text-slate-300 leading-relaxed max-w-2xl">
              Discover private coaches, classes, clinics, and rent gym floor
              space in one open marketplace built for athletes, parents,
              coaches, and gyms.
            </p>

            <div className="mt-6 sm:mt-8">
              <HeroSearch />
            </div>

            {/* Trust Pillars */}
            <div className="mt-6 sm:mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-center text-xs sm:text-sm text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                Free to Book · Pay Coach Directly
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                Auto-Synced Gym Portals
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                Spring Floor &amp; Gym Rentals
              </span>
            </div>
          </div>

          {/* Live Marketplace Offerings Tally Bar */}
          <div className="mt-5 sm:mt-6 max-w-3xl rounded-xl bg-slate-950/75 backdrop-blur-md border border-white/10 px-4 py-3 sm:px-5 sm:py-3.5 shadow-elevated">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 text-center">
              {liveTallies.map((item) => (
                <div key={item.label} className="flex flex-col items-center">
                  <span className="font-display font-extrabold text-xl sm:text-2xl text-white tracking-tight leading-none">
                    {item.count}
                  </span>
                  <span className="text-[11px] sm:text-xs text-slate-300 mt-1 leading-tight">
                    {item.label}
                  </span>
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-sky-400 hover:text-sky-300 mt-0.5 transition-colors"
                  >
                    View <span aria-hidden="true">→</span>
                  </Link>
                </div>
              ))}
            </div>
            <p className="text-center text-[10px] sm:text-[11px] text-slate-400 mt-2.5 pt-2 border-t border-white/10">
              Listed offerings and coaches. Check listings for availability and
              provider registration.
            </p>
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
              const matching = SERVICES.filter((s) => s.category === cat.name);
              const minPrice =
                matching.length > 0
                  ? Math.min(...matching.map((s) => getLowestPriceCents(s)))
                  : null;
              return (
                <Reveal key={cat.name} delayMs={idx * 50}>
                  <Link
                    href={`/browse?category=${encodeURIComponent(cat.name)}`}
                    className="group h-full bg-white rounded-2xl p-4 sm:p-6 border border-slate-200/90 shadow-card hover:shadow-elevated hover:-translate-y-0.5 hover:border-brand-300 transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5 mb-2 sm:mb-3">
                        <span className="text-[11px] sm:text-xs font-semibold text-brand-700 bg-brand-50 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full">
                          {minPrice ? `From ${formatPrice(minPrice)}` : "Browse category"}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-sm sm:text-lg text-slate-900 group-hover:text-brand-700 transition-colors leading-snug">
                        {cat.name}
                      </h3>
                      <p className="hidden sm:block mt-2 text-sm text-slate-600 leading-relaxed">
                        {cat.tagline}
                      </p>
                    </div>
                    <div className="mt-3 sm:mt-5 inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-brand-600 group-hover:translate-x-0.5 transition-transform">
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
                    2. Reserve free or click to gym
                  </h3>
                  <p className="mt-1 md:mt-2 text-xs md:text-sm text-slate-300 leading-relaxed">
                    Book participating coaches with $0 online fees (pay coach
                    directly), or register on the gym&apos;s portal.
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
