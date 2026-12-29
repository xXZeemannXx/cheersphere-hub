"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  LocateFixed,
  MapPin,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { COACHES, LOCATIONS, SERVICES } from "@/lib/data";
import { formatServiceStartingPrice } from "@/lib/pricing";
import {
  matchesLocationOrTextQuery,
  parseSearchQuery,
} from "@/lib/locationSearch";
import { Coach, GymLocation, Service } from "@/lib/types";
import { Coordinates, formatDistance, getDistanceMiles } from "@/lib/geo";
import type { GymsPageItem, GymsPageResponse } from "@/lib/catalogQuery";
import { CoachAvatar } from "./CoachAvatar";
import { Reveal } from "./Reveal";
import { SegmentedGlide } from "./SegmentedGlide";

interface GymsDirectoryProps {
  initialPageData?: GymsPageResponse;
  initialTab?: "gyms" | "clinics";
  initialQuery?: string;
  initialState?: string;
  initialCoaches?: Coach[];
  initialServices?: Service[];
  initialLocations?: GymLocation[];
}

const RADIUS_OPTIONS = [0, 25, 50, 100];

export function GymsDirectory({
  initialPageData,
  initialTab = "gyms",
  initialQuery = "",
  initialState = "",
  initialCoaches,
  initialServices,
  initialLocations,
}: GymsDirectoryProps = {}) {
  const liveCoaches =
    initialCoaches && initialCoaches.length > 0 ? initialCoaches : COACHES;
  const liveServices =
    initialServices && initialServices.length > 0 ? initialServices : SERVICES;
  const extraLiveLocations = (initialLocations || []).filter(
    (loc) =>
      !LOCATIONS.some((fallbackLoc) => fallbackLoc.id === loc.id) &&
      !loc.id.startsWith("popup_event_")
  );
  const foundingPartnerLocations = [
    ...LOCATIONS.map(
      (fallbackLoc) =>
        initialLocations?.find((l) => l.id === fallbackLoc.id) ?? fallbackLoc
    ),
    ...extraLiveLocations,
  ];
  const isInitialMount = useRef(true);
  const [directoryTab, setDirectoryTab] = useState<"gyms" | "clinics">(
    initialTab
  );
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [stateFilter, setStateFilter] = useState(initialState);
  const [userCoords, setUserCoords] = useState<Coordinates | null>(null);
  const [radiusMiles, setRadiusMiles] = useState<number>(0);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const [items, setItems] = useState<GymsPageItem[]>(
    initialPageData?.items || []
  );
  const [page, setPage] = useState(initialPageData?.page || 1);
  const [totalFiltered, setTotalFiltered] = useState(
    initialPageData?.totalFiltered || 0
  );
  const [totalPages, setTotalPages] = useState(
    initialPageData?.totalPages || 1
  );
  const [hasMore, setHasMore] = useState(initialPageData?.hasMore || false);
  const [gymsTotal, setGymsTotal] = useState(
    initialPageData?.gymsTotal || LOCATIONS.length
  );
  const [clinicsTotal, setClinicsTotal] = useState(
    initialPageData?.clinicsTotal || 0
  );
  const [availableStates, setAvailableStates] = useState<string[]>(
    initialPageData?.availableStates || []
  );
  const [loading, setLoading] = useState(!initialPageData);
  const [loadingMore, setLoadingMore] = useState(false);

  // Debounce search text
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  async function fetchGymsPage(targetPage: number, append: boolean) {
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const params = new URLSearchParams({
        tab: directoryTab,
        page: String(targetPage),
        pageSize: "24",
      });
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (stateFilter) params.set("state", stateFilter);
      if (userCoords) {
        params.set("lat", String(userCoords.lat));
        params.set("lng", String(userCoords.lng));
        if (radiusMiles > 0) params.set("radiusMiles", String(radiusMiles));
      }
      const res = await fetch(`/api/catalog/gyms?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as GymsPageResponse;
      setItems((prev) => (append ? [...prev, ...data.items] : data.items));
      setPage(data.page);
      setTotalFiltered(data.totalFiltered);
      setTotalPages(data.totalPages);
      setHasMore(data.hasMore);
      setGymsTotal(data.gymsTotal);
      setClinicsTotal(data.clinicsTotal);
      setAvailableStates(data.availableStates);
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      if (initialPageData) return;
    }
    fetchGymsPage(1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directoryTab, debouncedQuery, stateFilter, userCoords, radiusMiles]);

  function handleUseMyLocation() {
    if (userCoords) {
      setUserCoords(null);
      setRadiusMiles(0);
      setGeoError(null);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoError("Location is not supported in this browser.");
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setLocating(false);
      },
      () => {
        setGeoError(
          "Location permission denied. Allow location access to sort by distance."
        );
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  // Filter static founding partner gyms to match current search / state / radius
  const parsedSearchQuery = parseSearchQuery(debouncedQuery);
  const matchingStaticGyms =
    directoryTab === "gyms"
      ? foundingPartnerLocations.filter((loc) => {
          if (stateFilter && loc.state.toUpperCase() !== stateFilter) {
            return false;
          }
          if (
            parsedSearchQuery.kind !== "empty" &&
            !matchesLocationOrTextQuery(parsedSearchQuery, {
              gymName: loc.name,
              city: loc.city,
              state: loc.state,
              zip: loc.zip,
              address: loc.address,
              county: loc.county,
            })
          ) {
            return false;
          }
          if (userCoords && radiusMiles > 0) {
            const d = getDistanceMiles(userCoords, {
              lat: loc.lat,
              lng: loc.lng,
            });
            if (d > radiusMiles) return false;
          }
          return true;
        })
      : [];

  const totalMatchesWithStatic = totalFiltered + matchingStaticGyms.length;
  const shownCountWithStatic = items.length + matchingStaticGyms.length;
  const hasFilters = Boolean(query || stateFilter || userCoords);

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Search, State & Near Me Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-3 sm:p-4 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
          <div className="relative sm:col-span-6">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search gym name, city, state, or class"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search gym name, city, state, or class..."
              className="w-full min-h-[44px] pl-10 pr-8 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Filter by state"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
            >
              <option value="">All States</option>
              {availableStates.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locating}
              className={`w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl border text-xs sm:text-sm font-semibold transition-all ${
                userCoords
                  ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                  : "bg-white border-slate-200 hover:border-brand-300 text-slate-800"
              }`}
            >
              <LocateFixed
                className={`w-4 h-4 shrink-0 ${
                  locating
                    ? "animate-spin text-brand-600"
                    : userCoords
                    ? "text-emerald-600"
                    : "text-brand-600"
                }`}
              />
              {locating
                ? "Locating..."
                : userCoords
                ? "Nearest · Clear"
                : "Near me"}
            </button>
          </div>
        </div>

        {(userCoords || hasFilters) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-1.5">
              {userCoords && (
                <>
                  <span className="text-[11px] font-semibold text-slate-500 mr-1">
                    Radius:
                  </span>
                  {RADIUS_OPTIONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRadiusMiles(r)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                        radiusMiles === r
                          ? "bg-brand-600 text-white border-brand-600"
                          : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {r === 0 ? "Any" : `${r} mi`}
                    </button>
                  ))}
                </>
              )}
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setStateFilter("");
                  setUserCoords(null);
                  setRadiusMiles(0);
                  setGeoError(null);
                }}
                className="text-xs font-semibold text-brand-600 hover:underline inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                Clear filters
              </button>
            )}
          </div>
        )}
        {geoError && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            {geoError}
          </p>
        )}
      </div>

      {/* Clean 2-Tab Switcher with Tab Pill Glide: Real Gyms vs College Teams & Clinics */}
      <SegmentedGlide
        value={directoryTab}
        onChange={setDirectoryTab}
        options={[
          {
            value: "gyms",
            label: `Cheer Gyms & Rentals (${gymsTotal})`,
          },
          {
            value: "clinics",
            label: `College Teams & Clinics (${clinicsTotal})`,
          },
        ]}
      />

      {loading && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 text-center text-sm text-slate-500 animate-pulse">
          Loading {directoryTab === "gyms" ? "gyms" : "clinics"}...
        </div>
      )}

      {/* Dynamic Gyms OR College Teams & Clinics (server-paginated!) */}
      {!loading &&
        items.map(({ source: src, listings: gymListings, totalListings, distanceMiles }) => {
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
                        {distanceMiles !== null && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {formatDistance(distanceMiles)}
                          </span>
                        )}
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
                      {totalListings > 0 && (
                        <Link
                          href={`/browse?location=${src.id}`}
                          className="inline-flex items-center justify-center gap-1 py-1.5 px-3 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                        >
                          Browse ({totalListings})
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      )}
                      <a
                        href={src.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center justify-center gap-1 py-1.5 px-3 rounded-lg text-xs font-semibold ${
                          totalListings === 0
                            ? "bg-brand-600 hover:bg-brand-700 text-white"
                            : "bg-white hover:bg-slate-50 border border-slate-200 text-slate-700"
                        }`}
                      >
                        {totalListings === 0 ? "Clinics & Portal" : "Website"}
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

      {/* Founding Partner Gyms (only shown on Cheer Gyms & Rentals tab when matching filters) */}
      {!loading &&
        matchingStaticGyms.map((loc, idx) => {
        const coaches = liveCoaches.filter(
          (c) =>
            loc.coachIds.includes(c.id) ||
            (Array.isArray(c.locationIds) && c.locationIds.includes(loc.id))
        );
        const locServices = liveServices.filter((s) =>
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
                {locServices.length > 0 && (
                <div className="mt-4 pt-4 border-t border-slate-100">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {locServices.map((s) => {
                      const coach = liveCoaches.find((c) => c.id === s.coachId);
                      return (
                        <Link
                          key={s.id}
                          href={`/book?service=${encodeURIComponent(s.id)}&location=${encodeURIComponent(loc.id)}`}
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
                            {formatServiceStartingPrice(s)}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
                )}
              </div>
            </section>
          </Reveal>
        );
      })}

      {!loading && totalMatchesWithStatic === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <p className="font-display font-bold text-base text-slate-900">
            No {directoryTab === "gyms" ? "gyms" : "clinics"} match your filters
          </p>
          <p className="text-xs text-slate-500">
            Try clearing your search, switching states, or expanding the radius.
          </p>
        </div>
      )}

      {/* Server-Side Pagination / Load More Footer */}
      {!loading && totalMatchesWithStatic > 0 && (
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs font-medium text-slate-500">
            Showing <strong className="text-slate-900">{shownCountWithStatic}</strong>{" "}
            of <strong className="text-slate-900">{totalMatchesWithStatic}</strong>{" "}
            {directoryTab === "gyms" ? "gyms" : "college teams & clinics"}
            {totalPages > 1 ? ` · Page ${page} of ${totalPages}` : ""}
          </p>
          {hasMore && (
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => fetchGymsPage(page + 1, true)}
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-sm disabled:opacity-70 transition-colors"
            >
              {loadingMore ? "Loading more..." : "Load More"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
