"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  MapPin,
  ShieldAlert,
} from "lucide-react";
import {
  LOCATIONS,
  SERVICES,
  getCoachById,
  getLowestPriceCents,
  formatPrice,
} from "@/lib/data";
import { GymSource, ImportedListing } from "@/lib/types";
import { CoachAvatar } from "./CoachAvatar";
import { Reveal } from "./Reveal";

function isCollegeOrClinicSource(src: GymSource): boolean {
  if (
    src.platform === "linktree" ||
    src.id.startsWith("src_college_") ||
    src.id.startsWith("src_tour_")
  ) {
    return true;
  }
  return /\b(cheerleading|college|university|stunt industries|cheerforward|clinic tour)\b/i.test(
    src.gymName
  );
}

interface GymsDirectoryProps {
  initialSources?: GymSource[];
  initialListings?: ImportedListing[];
}

export function GymsDirectory({
  initialSources,
  initialListings,
}: GymsDirectoryProps = {}) {
  const hasInitial = Boolean(initialSources);
  const [directoryTab, setDirectoryTab] = useState<"gyms" | "clinics">("gyms");
  const [importedSources, setImportedSources] = useState<GymSource[]>(
    initialSources || []
  );
  const [importedListings, setImportedListings] = useState<ImportedListing[]>(
    initialListings || []
  );

  useEffect(() => {
    if (hasInitial) return;
    fetch("/api/importer?published=1")
      .then((r) => r.json())
      .then((data) => {
        setImportedSources(data.sources || []);
        setImportedListings(data.listings || []);
      })
      .catch(() => {});
  }, [hasInitial]);

  // Dynamically added sources (not already in static LOCATIONS)
  const dynamicSources = importedSources.filter(
    (src) =>
      !LOCATIONS.some((loc) =>
        src.gymName.toLowerCase().includes(loc.name.toLowerCase().slice(0, 10))
      )
  );
  const dynamicGyms = dynamicSources.filter(
    (src) => !isCollegeOrClinicSource(src)
  );
  const collegeAndClinicSources = dynamicSources.filter((src) =>
    isCollegeOrClinicSource(src)
  );
  const activeDynamicList =
    directoryTab === "gyms" ? dynamicGyms : collegeAndClinicSources;

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Clean 2-Tab Switcher: Real Gyms vs College Teams & Traveling Clinics */}
      <div className="inline-flex p-1 rounded-xl bg-slate-200/75">
        <button
          type="button"
          aria-pressed={directoryTab === "gyms"}
          onClick={() => setDirectoryTab("gyms")}
          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all ${
            directoryTab === "gyms"
              ? "bg-white text-brand-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Cheer Gyms &amp; Rentals ({LOCATIONS.length + dynamicGyms.length})
        </button>
        <button
          type="button"
          aria-pressed={directoryTab === "clinics"}
          onClick={() => setDirectoryTab("clinics")}
          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all ${
            directoryTab === "clinics"
              ? "bg-white text-brand-700 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          College Teams &amp; Clinics ({collegeAndClinicSources.length})
        </button>
      </div>

      {/* Dynamic Gyms OR College Teams & Clinics */}
      {activeDynamicList.map((src) => {
        const gymListings = importedListings.filter(
          (l) => l.sourceId === src.id
        );
        // Avoid showing a redundant bottom tile if there's only 1 listing pointing to the exact same URL as Website
        const distinctListings =
          gymListings.length === 1 &&
          gymListings[0].externalUrl.replace(/\/+$/, "") ===
            src.sourceUrl.replace(/\/+$/, "")
            ? []
            : gymListings;
        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${src.gymName} ${src.city} ${src.state}`
        )}`;

        return (
          <Reveal key={src.id}>
            <section
              id={src.id}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden"
            >
              <div className="p-3.5 sm:p-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="font-display font-extrabold text-base sm:text-lg text-slate-900">
                        {src.gymName}
                      </h2>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-50 text-brand-700">
                        {src.city}, {src.state}
                      </span>
                    </div>
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open directions in Google Maps"
                      className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 underline underline-offset-2 decoration-brand-300"
                    >
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{src.address}</span>
                      <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
                    </a>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {distinctListings.length > 0 && (
                      <Link
                        href={`/browse?location=${src.id}`}
                        className="inline-flex items-center justify-center gap-1 py-1.5 px-3 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                      >
                        Browse ({distinctListings.length})
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    )}
                    <a
                      href={src.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center justify-center gap-1 py-1.5 px-3 rounded-lg text-xs font-semibold ${
                        distinctListings.length === 0
                          ? "bg-brand-600 hover:bg-brand-700 text-white"
                          : "bg-white hover:bg-slate-50 border border-slate-200 text-slate-700"
                      }`}
                    >
                      {distinctListings.length === 0
                        ? "Clinics & Portal"
                        : "Website"}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                {distinctListings.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-slate-100">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {distinctListings.slice(0, 6).map((item) => (
                        <a
                          key={item.id}
                          href={item.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-brand-50/70 border border-slate-200/80 hover:border-brand-300 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {item.durationLabel} · {item.offeringType}
                            </p>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </Reveal>
        );
      })}

      {/* Founding Partner Gyms (only shown on Cheer Gyms & Rentals tab) */}
      {directoryTab === "gyms" &&
        LOCATIONS.map((loc, idx) => {
        const coaches = loc.coachIds
          .map((id) => getCoachById(id))
          .filter(Boolean);
        const locServices = SERVICES.filter((s) =>
          s.locationIds.includes(loc.id)
        );

        return (
          <Reveal key={loc.id} delayMs={idx * 60}>
            <section
              id={loc.slug}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden"
            >
              <div className="p-4 sm:p-6">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display font-extrabold text-xl sm:text-2xl text-slate-900">
                        {loc.name}
                      </h2>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-brand-50 text-brand-700">
                        {loc.county}
                      </span>
                    </div>
                    <a
                      href={loc.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open directions in Google Maps"
                      className="mt-1 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-brand-600 hover:text-brand-700 underline underline-offset-2 decoration-brand-300 hover:decoration-brand-600 transition-colors"
                    >
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{loc.address}</span>
                      <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
                    </a>
                    <p className="mt-2.5 text-xs sm:text-sm text-slate-600 leading-relaxed max-w-3xl">
                      {loc.description}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {loc.amenities.map((amenity) => (
                        <span
                          key={amenity}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold"
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                          {amenity}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 inline-flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200/70 px-3 py-2 text-[11px] text-amber-900">
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span>{loc.waiverNote}</span>
                    </div>
                  </div>

                  {/* Coaches at this gym */}
                  <div className="lg:w-72 shrink-0 bg-slate-50 rounded-xl p-4 border border-slate-200/80">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                      Coaches at this Gym ({coaches.length})
                    </h3>
                    <div className="space-y-2">
                      {coaches.map(
                        (coach) =>
                          coach && (
                            <Link
                              key={coach.id}
                              href={`/coaches/${coach.slug}`}
                              className="flex items-center gap-2.5 p-1.5 -mx-1.5 rounded-lg hover:bg-white transition-colors"
                            >
                              <CoachAvatar
                                coach={coach}
                                size="sm"
                                shape="circle"
                              />
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                                  {coach.name}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {coach.specialties.slice(0, 2).join(" · ")}
                                </p>
                              </div>
                            </Link>
                          )
                      )}
                    </div>

                    <div className="mt-3.5 pt-3 border-t border-slate-200/80">
                      <Link
                        href={`/browse?location=${loc.id}`}
                        className="flex items-center justify-center gap-1.5 w-full py-2 px-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-semibold"
                      >
                        Browse Offerings Here
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Quick Lesson Strip */}
                <div className="mt-4 pt-4 border-t border-slate-100">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {locServices.map((s) => {
                      const coach = getCoachById(s.coachId);
                      return (
                        <Link
                          key={s.id}
                          href={`/book?service=${s.id}&location=${loc.id}`}
                          className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-brand-50/70 border border-slate-200/80 hover:border-brand-300 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                              {s.title}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              with {coach?.name}
                            </p>
                          </div>
                          <span className="font-display font-extrabold text-xs sm:text-sm text-brand-700 shrink-0">
                            {formatPrice(getLowestPriceCents(s))}+
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          </Reveal>
        );
      })}
    </div>
  );
}
