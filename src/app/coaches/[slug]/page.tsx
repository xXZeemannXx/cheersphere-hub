import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  ShieldCheck,
  Star,
} from "lucide-react";
import { formatPrice } from "@/lib/data";
import {
  dbGetCoachById,
  dbListLocations,
  getServicesForCoach,
} from "@/lib/supabaseDb";
import { CoachAvatar } from "@/components/CoachAvatar";
import { CoachAvailabilityPreview } from "@/components/CoachAvailabilityPreview";
import { isStripeConfigured } from "@/lib/stripe";
import {
  CANCELLATION_POLICY,
  getCoachPaymentSummary,
} from "@/lib/policies";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const coach = await dbGetCoachById(slug);
  if (!coach) {
    return {
      title: "Coach Profile | CheerSphere",
      description: "Browse verified independent cheerleading coaches on CheerSphere.",
    };
  }
  const title = `${coach.name} — ${coach.role} | CheerSphere`;
  const description =
    coach.headline ||
    `Book private cheer lessons with ${coach.name} in ${coach.city}, ${coach.state}.`;
  const canonicalPath = `/coaches/${encodeURIComponent(coach.slug)}`;
  const url = `https://www.cheersphere.net${canonicalPath}`;
  return {
    title,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      title,
      description,
      url,
      type: "profile",
      ...(coach.photoUrl
        ? { images: [{ url: coach.photoUrl, alt: coach.name }] }
        : {}),
    },
  };
}

export default async function CoachProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [coach, allLocations] = await Promise.all([
    dbGetCoachById(slug),
    dbListLocations(),
  ]);
  if (!coach) notFound();

  const services = getServicesForCoach(coach);
  const onlineCheckoutEnabled = Boolean(
    isStripeConfigured() &&
      coach.stripe_account_id &&
      coach.stripe_charges_enabled
  );
  const locations = coach.locationIds
    .map((id) => allLocations.find((l) => l.id === id))
    .filter(Boolean);

  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-8 lg:px-10 py-4 sm:py-10">
      <Link
        href="/coaches"
        className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-brand-600 mb-3 sm:mb-6"
      >
        <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        All Coaches
      </Link>

      {/* Compact Above-the-Fold Header Card */}
      <div className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/90 shadow-card p-4 sm:p-8 mb-4 sm:mb-8">
        <div className="flex flex-row items-center gap-3.5 sm:gap-6">
          <div className="shrink-0 sm:hidden">
            <CoachAvatar coach={coach} size="md" shape="rounded" />
          </div>
          <div className="shrink-0 hidden sm:block">
            <CoachAvatar coach={coach} size="xl" shape="rounded" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-3">
              <h1 className="font-display font-extrabold text-xl sm:text-3xl text-slate-900 leading-tight">
                {coach.name}
              </h1>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 sm:px-3 sm:py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] sm:text-xs font-bold">
                <Star className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-amber-400 text-amber-400" />
                {coach.rating.toFixed(1)} ({coach.reviewCount})
              </span>
            </div>
            <p className="text-brand-600 font-semibold text-xs sm:text-base mt-0.5 truncate">
              {coach.role}
            </p>
            <div className="mt-1 sm:mt-2 flex flex-wrap items-center gap-x-3 sm:gap-x-5 gap-y-1 text-xs sm:text-sm text-slate-600">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-500" />
                {coach.city}, {coach.state}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                {coach.yearsExperience}+ yrs
              </span>
              <a
                href={`mailto:${coach.email}`}
                className="hidden sm:inline-flex items-center gap-1.5 text-brand-600 hover:underline"
              >
                <Mail className="w-4 h-4" />
                {coach.email}
              </a>
            </div>
          </div>
        </div>

        {/* Collapsible Bio & Credentials on Mobile so Scheduling sits right above the fold */}
        <details className="mt-3 pt-2.5 border-t border-slate-100 sm:hidden group">
          <summary className="text-xs font-semibold text-brand-700 cursor-pointer list-none flex items-center justify-between">
            <span>About {coach.name.split(" ")[0]}, Certifications &amp; Contact</span>
            <span className="text-[11px] text-slate-600 group-open:hidden">Show ▾</span>
            <span className="text-[11px] text-slate-600 hidden group-open:inline">Hide ▴</span>
          </summary>
          <div className="mt-2.5 space-y-3 text-xs text-slate-700">
            <p className="leading-relaxed">{coach.bio}</p>
            <a
              href={`mailto:${coach.email}`}
              className="inline-flex items-center gap-1.5 text-brand-600 font-semibold hover:underline"
            >
              <Mail className="w-3.5 h-3.5" />
              {coach.email}
            </a>
            <div className="flex flex-wrap gap-1.5">
              {coach.certifications.map((cert) => (
                <span
                  key={cert}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200/70 text-emerald-800 text-[11px] font-semibold"
                >
                  <Award className="w-3 h-3" />
                  {cert}
                </span>
              ))}
              {coach.specialties.map((spec) => (
                <span
                  key={spec}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold"
                >
                  {spec}
                </span>
              ))}
            </div>
          </div>
        </details>

        {/* Full Bio & Credentials on Desktop */}
        <div className="hidden sm:block">
          <p className="mt-5 text-slate-700 leading-relaxed max-w-4xl">
            {coach.bio}
          </p>

          <div className="mt-5 pt-5 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                Verified Certifications
              </h2>
              <div className="flex flex-wrap gap-2">
                {coach.certifications.map((cert) => (
                  <span
                    key={cert}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200/70 text-emerald-800 text-xs font-semibold"
                  >
                    <Award className="w-3.5 h-3.5" />
                    {cert}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                Coaching Specialties
              </h2>
              <div className="flex flex-wrap gap-2">
                {coach.specialties.map((spec) => (
                  <span
                    key={spec}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold"
                  >
                    {spec}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Bookable Lessons */}
        <div className="lg:col-span-2 space-y-5">
          {!coach.externalBookingUrl &&
            (locations[0]?.id || coach.homeGymId) && (
              <CoachAvailabilityPreview
                coachId={coach.id}
                coachFirstName={coach.name.split(" ")[0]}
                locationId={locations[0]?.id || coach.homeGymId}
                locationName={locations[0]?.name}
                defaultOpen
              />
            )}

          <h2 className="font-display font-extrabold text-2xl text-slate-900">
            Book a Private Lesson with {coach.name.split(" ")[0]}
          </h2>

          {services.map((service) => (
            <div
              key={service.id}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-xs font-semibold text-brand-700 bg-brand-50 px-2.5 py-1 rounded-full">
                  {service.category}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  {service.level} · {service.ageRange}
                </span>
              </div>

              <h3 className="font-display font-bold text-xl text-slate-900">
                {service.title}
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                {service.description}
              </p>

              <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {service.highlights.map((h) => (
                  <li
                    key={h}
                    className="flex items-start gap-2 text-xs text-slate-700"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>

              {/* Duration & Price Options */}
              <div className="mt-5 pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-wrap gap-2">
                  {service.options.map((opt) =>
                    coach.externalBookingUrl ? (
                      <a
                        key={opt.id}
                        href={coach.externalBookingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-brand-50 border border-slate-200 hover:border-brand-300 transition-colors"
                      >
                        <span className="text-xs font-semibold text-slate-700">
                          {opt.durationMinutes} min
                        </span>
                        <span className="font-display font-extrabold text-sm text-brand-700">
                          {formatPrice(opt.priceCents)}
                        </span>
                      </a>
                    ) : (
                      <Link
                        key={opt.id}
                        href={`/book?service=${service.id}&option=${opt.id}`}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-brand-50 border border-slate-200 hover:border-brand-300 transition-colors"
                      >
                        <span className="text-xs font-semibold text-slate-700">
                          {opt.durationMinutes} min
                        </span>
                        <span className="font-display font-extrabold text-sm text-brand-700">
                          {formatPrice(opt.priceCents)}
                        </span>
                      </Link>
                    )
                  )}
                </div>

                {coach.externalBookingUrl ? (
                  <a
                    href={coach.externalBookingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm shrink-0"
                  >
                    Book on Coach&apos;s Site
                    <ExternalLink className="w-4 h-4" />
                  </a>
                ) : (
                  <Link
                    href={`/book?service=${service.id}`}
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm shrink-0"
                  >
                    Choose Time
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
              </div>
            </div>
          ))}

          {/* Reviews */}
          <div className="pt-4">
            <h2 className="font-display font-extrabold text-xl text-slate-900 mb-4">
              Athlete &amp; Parent Reviews
            </h2>
            <div className="space-y-4">
              {coach.reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-5"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star
                          key={idx}
                          className="w-3.5 h-3.5 fill-amber-400 text-amber-400"
                        />
                      ))}
                    </div>
                    <span className="text-xs text-slate-500">{rev.date}</span>
                  </div>
                  <p className="text-sm text-slate-700">
                    &ldquo;{rev.text}&rdquo;
                  </p>
                  <p className="mt-2.5 text-xs font-semibold text-slate-900">
                    {rev.authorName}{" "}
                    <span className="font-normal text-slate-500">
                      · {rev.authorRole}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Sidebar: Locations & Policies */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6">
            <h3 className="font-display font-bold text-base text-slate-900 mb-4">
              Training Locations
            </h3>
            <div className="space-y-4">
              {locations.map(
                (loc) =>
                  loc && (
                    <div
                      key={loc.id}
                      className="pb-4 border-b border-slate-100 last:border-0 last:pb-0"
                    >
                      <p className="font-semibold text-sm text-slate-900">
                        {loc.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {loc.address}
                      </p>
                      <a
                        href={loc.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline mt-2"
                      >
                        Open in Google Maps
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 space-y-4">
            <div className="flex items-center gap-2 text-slate-900 font-display font-bold text-base">
              <ShieldCheck className="w-5 h-5 text-brand-600" />
              Booking &amp; Policies
            </div>
            <div className="text-xs text-slate-600 space-y-2.5 leading-relaxed">
              <p>
                <strong className="text-slate-900">Advance Notice:</strong> Book
                at least {coach.leadTimeHours} hours before your desired start
                time.
              </p>
              <p>
                <strong className="text-slate-900">Cancellation:</strong>{" "}
                {CANCELLATION_POLICY.shortSummary}{" "}
                <Link
                  href="/cancellation-policy"
                  className="font-semibold text-brand-600 hover:underline"
                >
                  Read full policy
                </Link>
              </p>
              <p>
                <strong className="text-slate-900">Payment:</strong>{" "}
                {getCoachPaymentSummary(
                  coach.name.split(" ")[0],
                  coach.paymentMethods,
                  onlineCheckoutEnabled
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
