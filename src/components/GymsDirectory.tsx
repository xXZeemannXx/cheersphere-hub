"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Globe,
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

export function GymsDirectory() {
  const [importedSources, setImportedSources] = useState<GymSource[]>([]);
  const [importedListings, setImportedListings] = useState<ImportedListing[]>(
    []
  );

  useEffect(() => {
    fetch("/api/importer?published=1")
      .then((r) => r.json())
      .then((data) => {
        setImportedSources(data.sources || []);
        setImportedListings(data.listings || []);
      })
      .catch(() => {});
  }, []);

  // Dynamically added gyms (not already in static LOCATIONS)
  const dynamicGyms = importedSources.filter(
    (src) =>
      !LOCATIONS.some((loc) =>
        src.gymName.toLowerCase().includes(loc.name.toLowerCase().slice(0, 10))
      )
  );

  return (
    <div className="space-y-8">
      {/* Newly Auto-Imported Gyms */}
      {dynamicGyms.map((src) => {
        const gymListings = importedListings.filter(
          (l) => l.sourceId === src.id
        );
        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${src.gymName} ${src.city} ${src.state}`
        )}`;

        return (
          <Reveal key={src.id}>
            <section
              id={src.id}
              className="bg-white rounded-3xl border border-brand-200/90 shadow-card overflow-hidden"
            >
              <div className="p-6 sm:p-8 lg:p-10">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                        <Globe className="w-3.5 h-3.5" />
                        Auto-Synced via {src.platform.toUpperCase()}
                      </span>
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-brand-50 text-brand-700">
                        {src.city}, {src.state}
                      </span>
                    </div>

                    <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 mt-2">
                      {src.gymName}
                    </h2>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-brand-600" />
                        {src.address}
                      </span>
                      <a
                        href={mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-brand-600 font-semibold hover:underline"
                      >
                        Directions
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                    <p className="mt-4 text-sm text-slate-600 leading-relaxed max-w-3xl">
                      {src.lastSyncSummary}
                    </p>
                  </div>

                  <div className="lg:w-80 shrink-0 bg-slate-50 rounded-2xl p-5 border border-slate-200/80 space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Auto-Synced Catalog ({gymListings.length})
                    </p>
                    <Link
                      href={`/browse?location=${src.id}`}
                      className="flex items-center justify-center gap-1.5 w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
                    >
                      Browse {gymListings.length} Offerings
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    <a
                      href={src.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-1.5 w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-sm font-semibold"
                    >
                      Open Gym Portal
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>

                {gymListings.length > 0 && (
                  <div className="mt-6 pt-6 border-t border-slate-100">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {gymListings.slice(0, 6).map((item) => (
                        <a
                          key={item.id}
                          href={item.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 hover:bg-brand-50/70 border border-slate-200/80 hover:border-brand-300 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {item.title}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {item.durationLabel} · {item.offeringType}
                            </p>
                          </div>
                          <ExternalLink className="w-4 h-4 text-brand-600 shrink-0" />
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

      {/* Founding Partner Gyms */}
      {LOCATIONS.map((loc, idx) => {
        const coaches = loc.coachIds
          .map((id) => getCoachById(id))
          .filter(Boolean);
        const locServices = SERVICES.filter((s) =>
          s.locationIds.includes(loc.id)
        );

        return (
          <Reveal key={loc.id} delayMs={idx * 80}>
            <section
              id={loc.slug}
              className="bg-white rounded-3xl border border-slate-200/90 shadow-card overflow-hidden"
            >
              <div className="p-6 sm:p-8 lg:p-10">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
                  <div className="flex-1">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-brand-50 text-brand-700">
                      {loc.county}
                    </span>
                    <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 mt-2">
                      {loc.name}
                    </h2>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-brand-600" />
                        {loc.address}
                      </span>
                      <a
                        href={loc.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-brand-600 font-semibold hover:underline"
                      >
                        Directions
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                    <p className="mt-4 text-sm text-slate-600 leading-relaxed max-w-3xl">
                      {loc.description}
                    </p>

                    <div className="mt-5 flex flex-wrap gap-2">
                      {loc.amenities.map((amenity) => (
                        <span
                          key={amenity}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          {amenity}
                        </span>
                      ))}
                    </div>

                    <div className="mt-5 inline-flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200/70 px-3.5 py-2.5 text-xs text-amber-900">
                      <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{loc.waiverNote}</span>
                    </div>
                  </div>

                  {/* Coaches at this gym */}
                  <div className="lg:w-80 shrink-0 bg-slate-50 rounded-2xl p-5 border border-slate-200/80">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                      Coaches at this Gym ({coaches.length})
                    </h3>
                    <div className="space-y-3">
                      {coaches.map(
                        (coach) =>
                          coach && (
                            <Link
                              key={coach.id}
                              href={`/coaches/${coach.slug}`}
                              className="flex items-center gap-3 p-2 -mx-2 rounded-xl hover:bg-white transition-colors"
                            >
                              <CoachAvatar
                                coach={coach}
                                size="sm"
                                shape="circle"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900 truncate">
                                  {coach.name}
                                </p>
                                <p className="text-xs text-slate-500 truncate">
                                  {coach.specialties.slice(0, 2).join(" · ")}
                                </p>
                              </div>
                            </Link>
                          )
                      )}
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-200/80">
                      <p className="text-xs font-semibold text-slate-500 mb-2">
                        {locServices.length} native lessons here
                      </p>
                      <Link
                        href={`/browse?location=${loc.id}`}
                        className="flex items-center justify-center gap-1.5 w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
                      >
                        Browse Offerings Here
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Quick Lesson Strip */}
                <div className="mt-6 pt-6 border-t border-slate-100">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {locServices.map((s) => {
                      const coach = getCoachById(s.coachId);
                      return (
                        <Link
                          key={s.id}
                          href={`/book?service=${s.id}&location=${loc.id}`}
                          className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 hover:bg-brand-50/70 border border-slate-200/80 hover:border-brand-300 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {s.title}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              with {coach?.name}
                            </p>
                          </div>
                          <span className="font-display font-extrabold text-sm text-brand-700 shrink-0">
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
