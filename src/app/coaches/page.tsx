import Link from "next/link";
import { Award, ArrowRight, MapPin, Star } from "lucide-react";
import {
  formatPrice,
  getLowestPriceCents,
} from "@/lib/data";
import { PINNED_FOUNDER_COACH_ID } from "@/lib/coachStore";
import {
  dbListCoaches,
  dbListLocations,
  getServicesForCoach,
} from "@/lib/supabaseDb";
import { CoachAvatar } from "@/components/CoachAvatar";
import { Reveal } from "@/components/Reveal";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Find Private Cheer Coaches | CheerSphere",
  description:
    "Browse verified independent cheerleading coaches for coed stunting, tumbling, flyer flexibility, and college tryout prep.",
};

export default async function CoachesPage() {
  const [coaches, allLocations] = await Promise.all([
    dbListCoaches(),
    dbListLocations(),
  ]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
            Open Coaching Marketplace
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-slate-900 mt-1">
            Verified Cheer Coaches
          </h1>
          <p className="text-slate-600 mt-2">
            Connect directly with certified private coaches for coed stunting,
            tumbling, flyer flexibility, and college tryout prep. Reserve free
            and pay your coach directly.
          </p>
        </div>
        <Link
          href="/account?role=coach"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm shrink-0 self-start md:self-auto"
        >
          List Your Coaching Profile
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      <div className="space-y-6">
        {coaches.map((coach, idx) => {
          const services = getServicesForCoach(coach);
          const gyms = coach.locationIds
            .map((id) => allLocations.find((l) => l.id === id))
            .filter(Boolean);
          const lowest =
            services.length > 0
              ? Math.min(...services.map((s) => getLowestPriceCents(s)))
              : 7500;
          const isFounder = coach.id === PINNED_FOUNDER_COACH_ID;

          return (
            <Reveal key={coach.id} delayMs={idx * 90}>
            <div
              className={`bg-white rounded-2xl border shadow-card p-6 sm:p-8 ${
                isFounder
                  ? "border-brand-300 ring-1 ring-brand-100"
                  : "border-slate-200/90"
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
                <div className="flex items-start gap-5 flex-1">
                  <CoachAvatar coach={coach} size="xl" shape="rounded" />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="font-display font-extrabold text-2xl text-slate-900">
                        {coach.name}
                      </h2>
                      {isFounder && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-brand-50 text-brand-700 border border-brand-200 px-2.5 py-0.5 rounded-full">
                          Founder · Featured Coach
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 rounded-full">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        {coach.rating.toFixed(1)} ({coach.reviewCount} reviews)
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-brand-600 mt-0.5">
                      {coach.role} · {coach.yearsExperience}+ Years Experience
                    </p>
                    <p className="text-sm text-slate-600 mt-3 leading-relaxed max-w-3xl">
                      {coach.bio}
                    </p>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {coach.certifications.map((cert) => (
                        <span
                          key={cert}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold"
                        >
                          <Award className="w-3.5 h-3.5 text-brand-600" />
                          {cert}
                        </span>
                      ))}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-brand-600" />
                        Trains at: {gyms.map((g) => g?.name).join(" & ")}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Action Column */}
                <div className="lg:w-64 shrink-0 bg-slate-50 rounded-xl p-5 border border-slate-200/80 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Private Lessons
                    </p>
                    <p className="font-display font-extrabold text-2xl text-slate-900 mt-0.5">
                      From {formatPrice(lowest)}
                    </p>
                    <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
                      {services.map((s) => (
                        <li key={s.id} className="flex justify-between gap-2">
                          <span className="truncate">{s.title}</span>
                          <span className="font-semibold text-slate-900 shrink-0">
                            {formatPrice(getLowestPriceCents(s))}+
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <Link
                      href={`/book?coach=${coach.id}`}
                      className="flex items-center justify-center gap-1.5 w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors"
                    >
                      Book with {coach.name.split(" ")[0]}
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <Link
                      href={`/coaches/${coach.slug}`}
                      className="flex items-center justify-center w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-sm font-semibold transition-colors"
                    >
                      View Full Profile
                    </Link>
                  </div>
                </div>
              </div>
            </div>
            </Reveal>
          );
        })}
      </div>
    </div>
  );
}
