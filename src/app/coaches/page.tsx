import Link from "next/link";
import { Award, ArrowRight, ExternalLink, MapPin, Star } from "lucide-react";
import {
  formatCoachStartingPrice,
  formatServiceStartingPrice,
} from "@/lib/pricing";
import { PINNED_FOUNDER_COACH_ID } from "@/lib/coachStore";
import {
  dbListCoaches,
  dbListLocations,
  getServicesForCoach,
} from "@/lib/supabaseDb";
import { CoachAvatar } from "@/components/CoachAvatar";
import { CoachAvailabilityPreview } from "@/components/CoachAvailabilityPreview";
import { Reveal } from "@/components/Reveal";
import { PAYMENT_POLICY } from "@/lib/policies";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Find Private Cheer Coaches | CheerSphere",
  description:
    "Browse verified independent cheerleading coaches for coed stunting, tumbling, flyer flexibility, and college tryout prep.",
  alternates: { canonical: "/coaches" },
  openGraph: {
    title: "Find Private Cheer Coaches | CheerSphere",
    description:
      "Browse verified independent cheerleading coaches for coed stunting, tumbling, flyer flexibility, and college tryout prep.",
    url: "https://www.cheersphere.net/coaches",
    type: "website",
  },
};

export default async function CoachesPage() {
  const [coaches, allLocations] = await Promise.all([
    dbListCoaches(),
    dbListLocations(),
  ]);

  return (
    <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-6 sm:py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-5 sm:mb-8">
        <div className="max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
            Open Coaching Marketplace
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-4xl text-slate-900 mt-0.5">
            Verified Cheer Coaches
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Private coaches for coed stunting, tumbling, flyer training, and
            college prep. {PAYMENT_POLICY.noParentBookingFeeBadge} — pay online
            (where available) or directly to your coach.
          </p>
        </div>
        <Link
          href="/account?role=coach"
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-semibold shadow-sm shrink-0 self-start md:self-auto"
        >
          List Your Coaching Profile
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="space-y-3 sm:space-y-5">
        {coaches.map((coach, idx) => {
          const services = getServicesForCoach(coach);
          const gyms = coach.locationIds
            .map((id) => allLocations.find((l) => l.id === id))
            .filter(Boolean);
          const startingLabel = formatCoachStartingPrice(services);
          const isFounder = coach.id === PINNED_FOUNDER_COACH_ID;
          const hasExternalLink = Boolean(coach.externalBookingUrl?.trim());
          const firstName = coach.name.split(" ")[0];

          return (
            <Reveal key={coach.id} delayMs={idx * 60}>
              <div
                className={`bg-white rounded-2xl border shadow-card p-3.5 sm:p-6 ${
                  isFounder
                    ? "border-brand-300 ring-1 ring-brand-100"
                    : "border-slate-200/90"
                }`}
              >
                {/* COMPACT MOBILE CARD (shows 3+ coaches per screen!) */}
                <div className="flex flex-col gap-2.5 sm:hidden">
                  <div className="flex items-start gap-3">
                    <CoachAvatar coach={coach} size="md" shape="rounded" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display font-extrabold text-base text-slate-900 truncate">
                          {coach.name}
                        </h2>
                        {coach.reviewCount > 0 ? (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded-full shrink-0">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            {coach.rating.toFixed(1)} ({coach.reviewCount})
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full shrink-0">
                            New coach
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-semibold text-brand-600 truncate">
                        {isFounder ? "Founder · " : ""}
                        {coach.role}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-brand-500 shrink-0" />
                        {gyms.length > 0
                          ? gyms.map((g) => g?.shortName || g?.name).join(" & ")
                          : `${coach.city}, ${coach.state}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="text-xs font-extrabold text-slate-900">
                      {startingLabel ?? "No lessons listed"}
                      <span className="text-[10px] font-medium text-slate-500 ml-1">
                        · {coach.specialties.slice(0, 2).join(", ")}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Link
                        href={`/coaches/${coach.slug}`}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold"
                      >
                        Profile
                      </Link>
                      {hasExternalLink ? (
                        <a
                          href={coach.externalBookingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-[11px] font-semibold"
                        >
                          Book
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <Link
                          href={`/book?coach=${coach.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-[11px] font-semibold"
                        >
                          Book
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  </div>
                  {!hasExternalLink && (gyms[0]?.id || coach.homeGymId) && (
                    <div className="pt-1">
                      <CoachAvailabilityPreview
                        coachId={coach.id}
                        coachFirstName={firstName}
                        locationId={gyms[0]?.id || coach.homeGymId}
                        locationName={gyms[0]?.shortName || gyms[0]?.name}
                        compact
                      />
                    </div>
                  )}
                </div>

                {/* DESKTOP / TABLET CARD */}
                <div className="hidden sm:flex flex-col lg:flex-row lg:items-start justify-between gap-6">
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
                      <p className="text-sm text-slate-600 mt-2.5 leading-relaxed max-w-3xl line-clamp-2">
                        {coach.bio}
                      </p>

                      <div className="mt-3 flex flex-wrap gap-2">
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

                      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-brand-600" />
                          Trains at:{" "}
                          {gyms.length > 0
                            ? gyms.map((g) => g?.name).join(" & ")
                            : `${coach.city}, ${coach.state}`}
                        </span>
                      </div>

                      {!hasExternalLink && (gyms[0]?.id || coach.homeGymId) && (
                        <div className="mt-3">
                          <CoachAvailabilityPreview
                            coachId={coach.id}
                            coachFirstName={firstName}
                            locationId={gyms[0]?.id || coach.homeGymId}
                            locationName={gyms[0]?.shortName || gyms[0]?.name}
                            compact
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Action Column */}
                  <div className="lg:w-64 shrink-0 bg-slate-50 rounded-xl p-4 border border-slate-200/80 flex flex-col justify-between gap-3.5">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Private Lessons
                      </p>
                      <p className="font-display font-extrabold text-2xl text-slate-900 mt-0.5">
                        {startingLabel ?? "No lessons listed"}
                      </p>
                      <ul className="mt-2.5 space-y-1 text-xs text-slate-600">
                        {services.slice(0, 3).map((s) => (
                          <li key={s.id} className="flex justify-between gap-2">
                            <span className="truncate">{s.title}</span>
                            <span className="font-semibold text-slate-900 shrink-0">
                              {formatServiceStartingPrice(s)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2">
                      {hasExternalLink ? (
                        <a
                          href={coach.externalBookingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-center gap-1.5 w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors"
                        >
                          Book with {firstName}
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      ) : (
                        <Link
                          href={`/book?coach=${coach.id}`}
                          className="flex items-center justify-center gap-1.5 w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors"
                        >
                          Book with {firstName}
                          <ArrowRight className="w-4 h-4" />
                        </Link>
                      )}
                      <Link
                        href={`/coaches/${coach.slug}`}
                        className="flex items-center justify-center w-full py-2 px-4 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-sm font-semibold transition-colors"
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
