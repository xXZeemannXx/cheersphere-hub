"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CalendarCheck,
  Clock,
  ExternalLink,
  Globe,
  List,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  COACHES,
  LOCATIONS,
  SERVICES,
  SKILL_CATEGORIES,
  getCoachById,
  getLocationById,
} from "@/lib/data";
import {
  formatCoachStartingPrice,
  formatServiceStartingPrice,
  getLowestPriceCents,
} from "@/lib/pricing";
import {
  RELATED_SKILL_CATEGORIES,
  matchesExactLocationId,
  matchesLocationOrTextQuery,
  matchesSkillCategory,
  parseSearchQuery,
} from "@/lib/locationSearch";
import { Coordinates, formatDistance, getDistanceMiles } from "@/lib/geo";
import { getAvailableSlots } from "@/lib/availability";
import type {
  BrowseGymGroup,
  BrowseMapPin,
  BrowsePageResponse,
} from "@/lib/catalogQuery";
import {
  Booking,
  Coach,
  GymLocation,
  ImportedListing,
  OfferingType,
  Service,
  SkillCategory,
} from "@/lib/types";
import Link from "next/link";
import { CoachAvatar } from "./CoachAvatar";
import { SegmentedGlide } from "./SegmentedGlide";

const GymMap = dynamic(() => import("./GymMap").then((m) => m.GymMap), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[360px] sm:h-[430px] rounded-2xl bg-slate-100 border border-slate-200 animate-pulse flex items-center justify-center text-sm text-slate-500 mb-6">
      Loading interactive NJ map...
    </div>
  ),
});

const OFFERING_TYPES: OfferingType[] = [
  "Private Lesson",
  "Class & Team",
  "Clinic & Open Gym",
  "Gym Rental",
];

function platformDisplayName(platform: ImportedListing["platform"]): string {
  switch (platform) {
    case "acuity":
      return "Acuity";
    case "iclasspro":
      return "iClassPro";
    case "jackrabbit":
      return "Jackrabbit";
    case "gomotion":
      return "GoMotion";
    case "linktree":
      return "Linktree";
    default:
      return "Gym Site";
  }
}

const RADIUS_OPTIONS = [0, 25, 50, 100];

interface BrowseCatalogProps {
  initialCoaches?: Coach[];
  initialServices?: Service[];
  initialBrowsePage?: BrowsePageResponse;
  initialApproxCoords?: Coordinates | null;
}

export function BrowseCatalog({
  initialCoaches,
  initialServices,
  initialBrowsePage,
  initialApproxCoords = null,
}: BrowseCatalogProps = {}) {
  const searchParams = useSearchParams();
  const listingsRef = useRef<HTMLDivElement>(null);
  const isInitialExternalMount = useRef(true);

  const [viewMode, setViewMode] = useState<"list" | "map">(
    searchParams.get("view") === "list" ? "list" : "map"
  );
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [debouncedQuery, setDebouncedQuery] = useState(
    searchParams.get("q") || ""
  );
  const [category, setCategory] = useState(searchParams.get("category") || "");
  const [bookingMode, setBookingMode] = useState<
    "all" | "native" | "external"
  >((searchParams.get("mode") as "all" | "native" | "external") || "all");
  const [offeringType, setOfferingType] = useState<string>(
    searchParams.get("type") || ""
  );
  const [coachId, setCoachId] = useState(searchParams.get("coach") || "");
  const [locationId, setLocationId] = useState(
    searchParams.get("location") || ""
  );
  const [stateFilter, setStateFilter] = useState(
    (searchParams.get("state") || "").toUpperCase()
  );
  const [dateFilter, setDateFilter] = useState(searchParams.get("date") || "");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [expandedGyms, setExpandedGyms] = useState<Record<string, boolean>>({});

  // Geolocation ("Use my location") + radius filter
  const [userCoords, setUserCoords] = useState<Coordinates | null>(null);
  const [radiusMiles, setRadiusMiles] = useState<number>(0);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const hasInitialExternal = Boolean(initialBrowsePage);
  const [liveCoaches, setLiveCoaches] = useState<Coach[]>(
    initialCoaches && initialCoaches.length > 0 ? initialCoaches : COACHES
  );
  const [liveServices, setLiveServices] = useState<Service[]>(
    initialServices && initialServices.length > 0 ? initialServices : SERVICES
  );
  const [liveBookings] = useState<Booking[]>([]);

  const [externalGroups, setExternalGroups] = useState<BrowseGymGroup[]>(
    initialBrowsePage?.groups || []
  );
  const [extPage, setExtPage] = useState(initialBrowsePage?.page || 1);
  const [extTotalGroups, setExtTotalGroups] = useState(
    initialBrowsePage?.totalGroups || 0
  );
  const [extTotalListings, setExtTotalListings] = useState(
    initialBrowsePage?.totalListings || 0
  );
  const [extHasMore, setExtHasMore] = useState(
    initialBrowsePage?.hasMore || false
  );
  const [availableStates, setAvailableStates] = useState<string[]>(
    initialBrowsePage?.availableStates || []
  );
  const [mapPins, setMapPins] = useState<BrowseMapPin[]>(
    initialBrowsePage?.mapPins || []
  );
  const [loadingImported, setLoadingImported] = useState(!hasInitialExternal);
  const [loadingMoreExt, setLoadingMoreExt] = useState(false);

  // Debounce search text for server queries
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  // Silently use browser GPS only if permission was already granted previously (no unsolicited prompt)
  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !navigator.geolocation ||
      !navigator.permissions?.query
    ) {
      return;
    }
    let cancelled = false;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((status) => {
        if (cancelled || status.state !== "granted") return;
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (cancelled) return;
            setUserCoords({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            });
          },
          () => {
            // silent fallback to IP approximate location
          },
          { enableHighAccuracy: false, timeout: 6000, maximumAge: 300_000 }
        );
      })
      .catch(() => {
        // ignore unsupported permissions API
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Fallback load of native coaches/services if not provided by SSR
  useEffect(() => {
    if (initialCoaches && initialServices) return;
    Promise.all([
      fetch("/api/coaches").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/services").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([cData, sData]) => {
        if (Array.isArray(cData?.coaches) && cData.coaches.length > 0) {
          setLiveCoaches(cData.coaches);
        }
        if (Array.isArray(sData?.services) && sData.services.length > 0) {
          setLiveServices(sData.services);
        }
      })
      .catch(() => {});
  }, [initialCoaches, initialServices]);

  async function fetchExternalBrowsePage(targetPage: number, append: boolean) {
    if (append) setLoadingMoreExt(true);
    else setLoadingImported(true);
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: "20",
      });
      if (!append) params.set("includeMapPins", "1");
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (category) params.set("category", category);
      if (offeringType) params.set("type", offeringType);
      if (locationId) params.set("locationId", locationId);
      if (stateFilter) params.set("state", stateFilter);
      if (userCoords) {
        params.set("lat", String(userCoords.lat));
        params.set("lng", String(userCoords.lng));
        if (radiusMiles > 0) params.set("radiusMiles", String(radiusMiles));
      }
      const res = await fetch(`/api/catalog/browse?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as BrowsePageResponse;
      setExternalGroups((prev) =>
        append ? [...prev, ...data.groups] : data.groups
      );
      setExtPage(data.page);
      setExtTotalGroups(data.totalGroups);
      setExtTotalListings(data.totalListings);
      setExtHasMore(data.hasMore);
      if (Array.isArray(data.availableStates)) {
        setAvailableStates(data.availableStates);
      }
      if (!append && Array.isArray(data.mapPins)) {
        setMapPins(data.mapPins);
      }
    } catch {
      // non-blocking
    } finally {
      setLoadingImported(false);
      setLoadingMoreExt(false);
    }
  }

  useEffect(() => {
    if (isInitialExternalMount.current) {
      isInitialExternalMount.current = false;
      if (hasInitialExternal) return;
    }
    if (bookingMode === "native" || coachId) return;
    fetchExternalBrowsePage(1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    debouncedQuery,
    category,
    offeringType,
    locationId,
    stateFilter,
    userCoords,
    radiusMiles,
    bookingMode,
    coachId,
  ]);

  // Merge static partner gyms with lightweight map pins for dropdown & interactive map
  const allLocations = useMemo<GymLocation[]>(() => {
    const merged: GymLocation[] = [...LOCATIONS];
    for (const pin of mapPins) {
      const alreadyExists = merged.some((loc) =>
        matchesExactLocationId(loc.id, pin.id)
      );
      if (!alreadyExists) {
        merged.push({
          id: pin.id,
          slug: pin.id,
          name: pin.name,
          shortName: pin.shortName,
          address: pin.address,
          city: pin.city,
          state: pin.state,
          zip: pin.zip || "",
          county: `${pin.city}, ${pin.state}`,
          lat: pin.lat,
          lng: pin.lng,
          description: "",
          amenities: [],
          waiverNote: "",
          googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `${pin.name} ${pin.city} ${pin.state}`
          )}`,
          coachIds: [],
        });
      }
    }
    return merged;
  }, [mapPins]);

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
          "Location permission denied. Allow location in browser settings to sort by distance."
        );
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  function getServiceNearestMiles(locationIds: string[]): number | null {
    if (!userCoords) return null;
    const distances = locationIds
      .map((id) => getLocationById(id))
      .filter(Boolean)
      .map((loc) =>
        getDistanceMiles(userCoords, { lat: loc!.lat, lng: loc!.lng })
      );
    return distances.length > 0 ? Math.min(...distances) : null;
  }

  const matchingNativeAllModes = useMemo(() => {
    if (offeringType && offeringType !== "Private Lesson") return [];
    const parsedQuery = parseSearchQuery(query);

    const list = liveServices.filter((service) => {
      if (
        category &&
        !matchesSkillCategory(
          { category: service.category, title: service.title },
          category
        )
      ) {
        return false;
      }
      if (coachId && service.coachId !== coachId) return false;
      if (
        locationId &&
        !(service.locationIds || []).some((id) =>
          matchesExactLocationId(locationId, id)
        )
      ) {
        return false;
      }
      if (stateFilter) {
        const coach =
          liveCoaches.find((c) => c.id === service.coachId) ||
          getCoachById(service.coachId);
        const matchesLocState = (service.locationIds || []).some(
          (id) =>
            (
              allLocations.find((l) => l.id === id) || getLocationById(id)
            )?.state.toUpperCase() === stateFilter
        );
        const matchesCoachState =
          coach?.state?.toUpperCase() === stateFilter;
        if (!matchesLocState && !matchesCoachState) return false;
      }
      if (userCoords && radiusMiles > 0) {
        const nearest = getServiceNearestMiles(service.locationIds);
        if (nearest === null || nearest > radiusMiles) return false;
      }

      // Filter by exact date availability (for traveling athletes & tight deadlines!)
      if (dateFilter) {
        const coach =
          liveCoaches.find((c) => c.id === service.coachId) ||
          getCoachById(service.coachId);
        if (!coach) return false;
        const locsToCheck = locationId
          ? [locationId]
          : Array.from(
              new Set([
                ...(service.locationIds || []),
                ...(coach.locationIds || []),
              ])
            );
        const minDuration = service.options?.[0]?.durationMinutes || 60;
        const hasOpenSlotOnDate = locsToCheck.some((locId) =>
          getAvailableSlots({
            coach,
            locationId: locId,
            date: dateFilter,
            durationMinutes: minDuration,
            existingBookings: liveBookings,
          }).some((slot) => slot.available)
        );
        if (!hasOpenSlotOnDate) return false;
      }

      if (parsedQuery.kind !== "empty") {
        const coach =
          liveCoaches.find((c) => c.id === service.coachId) ||
          getCoachById(service.coachId);
        const venueLocations = (service.locationIds || [])
          .map(
            (locId) =>
              allLocations.find((l) => l.id === locId) || getLocationById(locId)
          )
          .filter((l): l is GymLocation => Boolean(l));

        if (parsedQuery.kind === "location") {
          const matchesAnyVenue = venueLocations.some((l) =>
            matchesLocationOrTextQuery(parsedQuery, {
              gymName: l.name,
              city: l.city,
              state: l.state,
              zip: l.zip,
              address: l.address,
              county: l.county,
            })
          );
          const matchesCoachHome =
            venueLocations.length === 0 &&
            matchesLocationOrTextQuery(parsedQuery, {
              city: coach?.city || "",
              state: coach?.state || "",
            });
          if (!matchesAnyVenue && !matchesCoachHome) return false;
        } else {
          const matchedText = matchesLocationOrTextQuery(parsedQuery, {
            gymName: venueLocations.map((l) => l.name).join(" "),
            city: venueLocations.map((l) => l.city).join(" "),
            state: venueLocations.map((l) => l.state).join(" "),
            zip: venueLocations.map((l) => l.zip).join(" "),
            address: venueLocations.map((l) => l.address).join(" "),
            county: venueLocations.map((l) => l.county).join(" "),
            extraText: [
              service.title,
              service.category,
              service.shortDescription,
              service.level,
              coach?.name || "",
              coach?.city || "",
              coach?.state || "",
            ],
          });
          if (!matchedText) return false;
        }
      }
      return true;
    });

    if (userCoords) {
      return [...list].sort((a, b) => {
        const da = getServiceNearestMiles(a.locationIds) ?? 9999;
        const db = getServiceNearestMiles(b.locationIds) ?? 9999;
        return da - db;
      });
    }
    return [...list].sort(
      (a, b) => getLowestPriceCents(a) - getLowestPriceCents(b)
    );
  }, [
    offeringType,
    query,
    category,
    coachId,
    locationId,
    dateFilter,
    stateFilter,
    userCoords,
    radiusMiles,
    liveServices,
    liveCoaches,
    liveBookings,
    allLocations,
  ]);

  const filteredNative =
    bookingMode === "external" ? [] : matchingNativeAllModes;

  const visibleExternalGroups =
    bookingMode === "native" || coachId ? [] : externalGroups;
  const externalListingsCount =
    bookingMode === "native" || coachId ? 0 : extTotalListings;

  const hasActiveFilter = Boolean(
    debouncedQuery ||
      stateFilter ||
      category ||
      locationId ||
      offeringType ||
      coachId ||
      dateFilter ||
      bookingMode !== "all"
  );

  // Gym markers with accurate offering counts for the interactive map (exact ID matching, active filters)
  const mapGyms = useMemo(() => {
    const items = allLocations.map((loc) => {
      const nativeCount = filteredNative.filter((s) =>
        (s.locationIds || []).some((id) => matchesExactLocationId(loc.id, id))
      ).length;
      const externalCount =
        bookingMode === "native" || coachId
          ? 0
          : mapPins
              .filter((p) => matchesExactLocationId(loc.id, p.id))
              .reduce((sum, p) => sum + p.externalCount, 0);
      return {
        location: loc,
        nativeCount,
        externalCount,
        totalOfferings: nativeCount + externalCount,
      };
    });

    if (!hasActiveFilter) return items;
    return items.filter(
      (g) =>
        g.totalOfferings > 0 ||
        (locationId && matchesExactLocationId(locationId, g.location.id))
    );
  }, [
    allLocations,
    mapPins,
    filteredNative,
    bookingMode,
    coachId,
    hasActiveFilter,
    locationId,
  ]);

  const totalCount = filteredNative.length + externalListingsCount;
  const activeDropdownCount = [
    offeringType,
    coachId,
    locationId,
    stateFilter,
    dateFilter,
  ].filter(Boolean).length;
  const hasFilters = Boolean(
    query ||
      category ||
      offeringType ||
      coachId ||
      locationId ||
      stateFilter ||
      dateFilter ||
      userCoords ||
      bookingMode !== "all"
  );

  function clearFilters() {
    setQuery("");
    setCategory("");
    setBookingMode("all");
    setOfferingType("");
    setCoachId("");
    setLocationId("");
    setStateFilter("");
    setDateFilter("");
    setUserCoords(null);
    setRadiusMiles(0);
    setGeoError(null);
  }

  return (
    <div>
      {/* Top Controls Row: List/Map Toggle + Use My Location */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 sm:mb-4">
        {/* Map | List Toggle with Tab Pill Glide (Map is default) */}
        <SegmentedGlide
          value={viewMode}
          onChange={setViewMode}
          size="sm"
          options={[
            {
              value: "map",
              label: (
                <>
                  <MapIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  Map
                </>
              ),
            },
            {
              value: "list",
              label: (
                <>
                  <List className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  List
                </>
              ),
            },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          {userCoords && (
            <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
              {RADIUS_OPTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRadiusMiles(r)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    radiusMiles === r
                      ? "bg-brand-600 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {r === 0 ? "Any" : `${r}m`}
                </button>
              ))}
            </div>
          )}
          {/* Use My Location Button */}
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={locating}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2.5 rounded-xl border text-xs sm:text-sm font-semibold shadow-sm transition-all active:scale-95 ${
              userCoords
                ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                : "bg-white border-slate-200 hover:border-brand-300 text-slate-800"
            }`}
          >
            <LocateFixed
              className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                locating
                  ? "animate-spin text-brand-600"
                  : userCoords
                  ? "text-emerald-600"
                  : "text-brand-600"
              }`}
            />
            {locating
              ? "Finding you..."
              : userCoords
              ? "Nearest · Clear"
              : "Near me"}
          </button>
        </div>
      </div>

      {geoError && (
        <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
          {geoError}
        </div>
      )}

      {/* Interactive Map View (Default on Explore) */}
      {viewMode === "map" && (
        <GymMap
          gyms={mapGyms}
          selectedLocationId={locationId}
          onSelectLocation={(id) => setLocationId(id)}
          userCoords={userCoords}
          initialApproxCoords={initialApproxCoords}
          radiusMiles={radiusMiles}
          hasExplicitFilter={Boolean(
            stateFilter || debouncedQuery || locationId || category
          )}
          onScrollToListings={() =>
            listingsRef.current?.scrollIntoView({ behavior: "smooth" })
          }
        />
      )}

      {/* Booking Mode Toggle (All vs Native CheerSphere vs External Auto-Imported Gyms) */}
      <div className="inline-flex p-0.5 sm:p-1 rounded-xl sm:rounded-2xl bg-slate-200/75 mb-2.5 sm:mb-4 max-w-full overflow-x-auto no-scrollbar">
        {[
          {
            id: "all" as const,
            label: `All (${matchingNativeAllModes.length + extTotalListings})`,
          },
          {
            id: "native" as const,
            label: `CheerSphere (${matchingNativeAllModes.length})`,
          },
          {
            id: "external" as const,
            label: `Gyms (${extTotalListings})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setBookingMode(tab.id)}
            className={`px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg sm:rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
              bookingMode === tab.id
                ? "bg-white text-brand-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Skill Category Pills — Swipeable on Mobile */}
      <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-1.5 sm:gap-2 mb-2.5 sm:mb-5 pb-0.5 -mx-4 px-4 sm:mx-0 sm:px-0">
        <button
          type="button"
          onClick={() => setCategory("")}
          className={`px-3 py-1.5 sm:px-4 sm:py-2 rounded-full text-xs sm:text-sm font-semibold transition-all shrink-0 whitespace-nowrap ${
            category === ""
              ? "bg-brand-600 text-white shadow-sm"
              : "bg-white text-slate-700 border border-slate-200 hover:border-brand-300"
          }`}
        >
          All Skills
        </button>
        {SKILL_CATEGORIES.map((cat) => {
          const active = category === cat.name;
          return (
            <button
              key={cat.name}
              type="button"
              onClick={() => setCategory(active ? "" : cat.name)}
              className={`px-3 py-1.5 sm:px-4 sm:py-2 rounded-full text-xs sm:text-sm font-semibold transition-all shrink-0 whitespace-nowrap ${
                active
                  ? "bg-brand-600 text-white shadow-sm"
                  : "bg-white text-slate-700 border border-slate-200 hover:border-brand-300"
              }`}
            >
              {cat.name}
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div
        ref={listingsRef}
        className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-2.5 sm:p-4 mb-4 sm:mb-8 scroll-mt-20"
      >
        <div className="flex items-center gap-2 sm:hidden">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search skill, gym, or coach"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search skill, gym, or coach..."
              className="w-full h-11 pl-10 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
            />
          </div>
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            className={`h-11 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
              mobileFiltersOpen || activeDropdownCount > 0
                ? "bg-brand-50 border-brand-300 text-brand-700"
                : "bg-slate-50 border-slate-200 text-slate-700"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            Filters
            {activeDropdownCount > 0 && (
              <span className="w-5 h-5 rounded-full bg-brand-600 text-white text-[10px] font-bold flex items-center justify-center">
                {activeDropdownCount}
              </span>
            )}
          </button>
        </div>

        <div
          className={`${
            mobileFiltersOpen
              ? "grid mt-3 pt-3 border-t border-slate-100"
              : "hidden"
          } sm:grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-center`}
        >
          <div className="relative hidden sm:block">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search skill, gym, or coach"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search skill, gym, or coach..."
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
            />
          </div>

          <div className="relative">
            <input
              type="date"
              aria-label="Filter by available date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              title="Filter coaches with open slots on this date"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white"
            />
          </div>

          <select
            aria-label="Filter by offering type"
            value={offeringType}
            onChange={(e) => setOfferingType(e.target.value)}
            className="w-full py-2.5 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white cursor-pointer"
          >
            <option value="">All Offering Types</option>
            {OFFERING_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by gym location"
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
            className="w-full py-2.5 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white cursor-pointer"
          >
            <option value="">All Gyms ({allLocations.length} Locations)</option>
            {allLocations.map((loc) => {
              const dist = userCoords
                ? ` · ${formatDistance(
                    getDistanceMiles(userCoords, { lat: loc.lat, lng: loc.lng })
                  )}`
                : "";
              return (
                <option key={loc.id} value={loc.id}>
                  {loc.shortName}
                  {dist}
                </option>
              );
            })}
          </select>

          <select
            aria-label="Filter by state"
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="w-full py-2.5 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white cursor-pointer"
          >
            <option value="">All States</option>
            {availableStates.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by CheerSphere coach"
            value={coachId}
            onChange={(e) => setCoachId(e.target.value)}
            className="w-full py-2.5 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white cursor-pointer"
          >
            <option value="">All Native Coaches ({liveCoaches.length})</option>
            {liveCoaches.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <SlidersHorizontal className="w-3.5 h-3.5 text-brand-600" />
            Showing {totalCount} offerings ({filteredNative.length} native ·{" "}
            {externalListingsCount} auto-synced)
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-brand-600 hover:text-brand-700 font-semibold"
            >
              <X className="w-3.5 h-3.5" />
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* SECTION 1: NATIVE CHEERSPHERE COACHES (1 COMPACT CARD PER COACH) */}
      {filteredNative.length > 0 && (() => {
        const coachGroups: {
          coach: Coach;
          services: Service[];
          lowestPrice: number;
        }[] = [];
        const byCoach = new Map<string, (typeof coachGroups)[number]>();
        for (const svc of filteredNative) {
          const coach =
            liveCoaches.find((c) => c.id === svc.coachId) ||
            getCoachById(svc.coachId);
          if (!coach) continue;
          let grp = byCoach.get(coach.id);
          if (!grp) {
            grp = {
              coach,
              services: [],
              lowestPrice: getLowestPriceCents(svc),
            };
            byCoach.set(coach.id, grp);
            coachGroups.push(grp);
          }
          grp.services.push(svc);
          const p = getLowestPriceCents(svc);
          if (p < grp.lowestPrice) grp.lowestPrice = p;
        }

        return (
          <div className="mb-6 sm:mb-8">
            <div className="flex items-center justify-between gap-2 mb-2.5 sm:mb-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                <CalendarCheck className="w-3.5 h-3.5" />
                Coaches on CheerSphere ({coachGroups.length})
              </span>
              <span className="text-[11px] text-slate-500 hidden sm:inline">
                Instant booking · Pay online or directly to coach · No booking fees for parents
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
              {coachGroups.map(({ coach, services: coachSvcs }) => {
                const dist = getServiceNearestMiles(
                  coachSvcs.flatMap((s) => s.locationIds)
                );
                const coachFromLabel = formatCoachStartingPrice(coachSvcs);
                return (
                  <div
                    key={coach.id}
                    className="bg-white rounded-2xl border border-slate-200/90 shadow-card hover:border-brand-300 transition-all p-3 sm:p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <Link
                        href={`/coaches/${coach.slug}`}
                        className="flex items-center gap-2.5 min-w-0 flex-1"
                      >
                        <CoachAvatar coach={coach} size="sm" shape="rounded" />
                        <div className="min-w-0">
                          <p className="font-display font-extrabold text-sm sm:text-base text-slate-900 truncate leading-tight">
                            {coach.name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {coach.city}, {coach.state}
                            {dist !== null ? ` · ${formatDistance(dist)}` : ""}
                            {coachFromLabel ? ` · ${coachFromLabel.toLowerCase()}` : ""}
                          </p>
                        </div>
                      </Link>
                      <Link
                        href={
                          coach.externalBookingUrl || `/coaches/${coach.slug}`
                        }
                        target={coach.externalBookingUrl ? "_blank" : undefined}
                        rel={
                          coach.externalBookingUrl
                            ? "noopener noreferrer"
                            : undefined
                        }
                        className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shrink-0 shadow-xs"
                      >
                        Book
                      </Link>
                    </div>

                    {/* Compact clickable lesson chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {coachSvcs.map((svc) => (
                        <Link
                          key={svc.id}
                          href={
                            coach.externalBookingUrl ||
                            `/book?service=${encodeURIComponent(svc.id)}`
                          }
                          target={
                            coach.externalBookingUrl ? "_blank" : undefined
                          }
                          rel={
                            coach.externalBookingUrl
                              ? "noopener noreferrer"
                              : undefined
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 hover:bg-brand-50 border border-slate-200/90 hover:border-brand-300 text-[11px] font-semibold text-slate-700 hover:text-brand-800 transition-colors"
                        >
                          <span className="truncate max-w-[150px]">
                            {svc.title}
                          </span>
                          <span className="text-brand-700 font-bold">
                            {formatServiceStartingPrice(svc)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* SECTION 2: AUTO-IMPORTED EXTERNAL GYM & TEAM LISTINGS — SERVER-PAGINATED */}
      {loadingImported && bookingMode !== "native" && !coachId && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 text-center text-sm text-slate-500 animate-pulse">
          Loading matching gyms &amp; listings...
        </div>
      )}

      {!loadingImported && visibleExternalGroups.length > 0 && (
        <div className="space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold">
              <Globe className="w-3.5 h-3.5 text-brand-600" />
              Gyms &amp; Teams ({extTotalGroups} · {extTotalListings} options)
            </span>
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              Direct links to each gym or team&apos;s registration page
            </span>
          </div>

          {visibleExternalGroups.map((group) => {
            const dist = group.distanceMiles;
            const isExpanded = Boolean(expandedGyms[group.gymName]);
            const visibleItems = isExpanded
              ? group.items
              : group.items.slice(0, 4);
            const hiddenCount = group.items.length - visibleItems.length;

            return (
              <div
                key={`${group.sourceId}_${group.gymName}`}
                className="bg-slate-50/80 rounded-2xl border border-slate-200/90 p-3 sm:p-4 space-y-2"
              >
                {/* Compact Gym / Team Header */}
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h3 className="font-display font-extrabold text-sm sm:text-base text-slate-900 truncate">
                        {group.gymName}
                      </h3>
                      <span className="shrink-0 text-[10px] font-bold text-slate-500 bg-white border border-slate-200 px-1.5 py-0.5 rounded-full">
                        {group.items.length}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                      <span>
                        {group.city}, {group.state}
                      </span>
                      {dist !== null && (
                        <span className="font-semibold text-emerald-700">
                          · {formatDistance(dist)}
                        </span>
                      )}
                    </p>
                  </div>
                  <span className="text-[10px] font-bold text-brand-700 bg-brand-50 border border-brand-200/70 px-2 py-0.5 rounded-full shrink-0">
                    {platformDisplayName(group.platform)}
                  </span>
                </div>

                {/* Ultra-Compact Listing Rows */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 sm:gap-2">
                  {visibleItems.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white rounded-xl border border-slate-200/80 hover:border-brand-300 transition-colors px-3 py-2 flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-xs sm:text-sm text-slate-900 truncate leading-snug">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {item.offeringType}
                          {item.priceLabel ? ` · ${item.priceLabel}` : ""}
                          {item.durationLabel
                            ? ` · ${item.durationLabel}`
                            : ""}
                        </p>
                      </div>
                      <a
                        href={item.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          fetch("/api/analytics", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ type: "referral_click" }),
                            keepalive: true,
                          }).catch(() => {});
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-brand-700 text-white text-[11px] font-semibold transition-colors shrink-0"
                      >
                        Open
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  ))}
                </div>

                {/* Show All / Collapse Toggle */}
                {group.items.length > 4 && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedGyms((prev) => ({
                        ...prev,
                        [group.gymName]: !prev[group.gymName],
                      }))
                    }
                    className="w-full py-1.5 rounded-lg bg-white hover:bg-brand-50 border border-slate-200 text-[11px] font-semibold text-brand-700 transition-colors"
                  >
                    {isExpanded
                      ? "Show fewer"
                      : `Show all ${group.items.length} options (+${hiddenCount} more)`}
                  </button>
                )}
              </div>
            );
          })}

          {extHasMore && (
            <div className="pt-1 flex justify-center">
              <button
                type="button"
                disabled={loadingMoreExt}
                onClick={() => fetchExternalBrowsePage(extPage + 1, true)}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-sm disabled:opacity-70 transition-colors"
              >
                {loadingMoreExt
                  ? "Loading more gyms..."
                  : `Load More Gyms (Showing ${visibleExternalGroups.length} of ${extTotalGroups})`}
              </button>
            </div>
          )}

          {/* Single clean footer claim link */}
          <div className="pt-1 text-center">
            <a
              href="/account?role=gym"
              className="text-xs font-semibold text-slate-500 hover:text-brand-600 transition-colors"
            >
              Manage a gym or college team? Claim or update your listing →
            </a>
          </div>
        </div>
      )}

      {!loadingImported && totalCount === 0 && (() => {
        const relatedSkills = category
          ? RELATED_SKILL_CATEGORIES[category as SkillCategory] || []
          : [];
        return (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center">
            <h3 className="font-display font-bold text-lg text-slate-900">
              {category
                ? `No ${category} offerings ${
                    query.trim() ? `found for "${query.trim()}"` : "listed yet"
                  }`
                : "No cheer offerings match those filters"}
            </h3>
            <p className="text-sm text-slate-600 mt-1.5 max-w-md mx-auto">
              {relatedSkills.length > 0
                ? "Explore a related skill below or clear your filters to browse all CheerSphere coaches and synced gyms."
                : "Try clearing a filter to see all native CheerSphere coaches and auto-synced gym offerings."}
            </p>
            {relatedSkills.length > 0 && (
              <div className="mt-5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  Related skills
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {relatedSkills.map((skill) => (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => setCategory(skill)}
                      className="px-4 py-2 rounded-full bg-brand-50 hover:bg-brand-100 border border-brand-200 text-brand-700 text-xs sm:text-sm font-semibold transition-colors"
                    >
                      {skill}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={clearFilters}
              className="mt-5 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
            >
              Show All Offerings
            </button>
          </div>
        );
      })()}
    </div>
  );
}
