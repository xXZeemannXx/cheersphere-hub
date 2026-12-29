import {
  dbListGymSources,
  dbListImportedListings,
  dbListLocations,
} from "./supabaseDb";
import { LOCATIONS } from "./data";
import { getDistanceMiles } from "./geo";
import {
  isListingPubliclyValid,
  normalizeSpotsLabel,
} from "./listingHygiene";
import {
  extractZip5,
  getCanonicalLocationId,
  isMappedPartnerSourceId,
  matchesExactLocationId,
  matchesLocationOrTextQuery,
  matchesSkillCategory,
  parseSearchQuery,
} from "./locationSearch";
import { GymLocation, GymSource, ImportedListing } from "./types";

const CACHE_TTL_MS = 60_000;

interface CatalogSnapshot {
  fetchedAt: number;
  sources: GymSource[];
  locations: GymLocation[];
  publishedListings: ImportedListing[];
  listingsBySourceId: Map<string, ImportedListing[]>;
}

const globalCatalogCache = globalThis as typeof globalThis & {
  __cheersphereCatalogSnapshot?: CatalogSnapshot;
};

export function invalidateCatalogSnapshot() {
  globalCatalogCache.__cheersphereCatalogSnapshot = undefined;
}

async function getCatalogSnapshot(): Promise<CatalogSnapshot> {
  const existing = globalCatalogCache.__cheersphereCatalogSnapshot;
  if (existing && Date.now() - existing.fetchedAt < CACHE_TTL_MS) {
    return existing;
  }

  const [sources, rawPublishedListings, locations] = await Promise.all([
    dbListGymSources(),
    dbListImportedListings(true),
    dbListLocations(),
  ]);

  const publishedListings = rawPublishedListings
    .filter((item) => isListingPubliclyValid(item))
    .map((item) => ({
      ...item,
      priceLabel: normalizeSpotsLabel(item.priceLabel),
    }));

  const listingsBySourceId = new Map<string, ImportedListing[]>();
  for (const item of publishedListings) {
    const arr = listingsBySourceId.get(item.sourceId) || [];
    arr.push(item);
    listingsBySourceId.set(item.sourceId, arr);
  }

  const snapshot: CatalogSnapshot = {
    fetchedAt: Date.now(),
    sources,
    locations,
    publishedListings,
    listingsBySourceId,
  };
  globalCatalogCache.__cheersphereCatalogSnapshot = snapshot;
  return snapshot;
}

export function isCollegeOrClinicSource(src: GymSource): boolean {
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

export function isPublicReadySource(src: GymSource): boolean {
  const city = (src.city || "").trim().toLowerCase();
  const state = (src.state || "").trim().toUpperCase();
  return (
    src.status !== "needs_review" &&
    Boolean(city) &&
    city !== "united states" &&
    Boolean(state) &&
    state !== "US"
  );
}

function isStaticPartnerDuplicate(src: GymSource): boolean {
  return isMappedPartnerSourceId(src.id);
}

function normalizeState(raw?: string): string {
  return (raw || "").trim().toUpperCase();
}

function hasValidCoords(lat?: number, lng?: number): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    !(lat === 0 && lng === 0)
  );
}

export interface GymsPageItem {
  source: GymSource;
  listings: ImportedListing[];
  totalListings: number;
  distanceMiles: number | null;
}

export interface GymsPageResponse {
  items: GymsPageItem[];
  page: number;
  pageSize: number;
  totalFiltered: number;
  totalPages: number;
  hasMore: boolean;
  gymsTotal: number;
  clinicsTotal: number;
  availableStates: string[];
}

export interface GymsQueryParams {
  tab?: "gyms" | "clinics";
  q?: string;
  state?: string;
  lat?: number;
  lng?: number;
  radiusMiles?: number;
  page?: number;
  pageSize?: number;
}

export async function queryGymsPage(
  params: GymsQueryParams = {}
): Promise<GymsPageResponse> {
  const snapshot = await getCatalogSnapshot();
  const tab = params.tab === "clinics" ? "clinics" : "gyms";
  const parsedQuery = parseSearchQuery(params.q || "");
  const stateFilter = normalizeState(params.state);
  const page = Math.max(1, Math.floor(params.page || 1));
  const pageSize = Math.min(50, Math.max(1, Math.floor(params.pageSize || 24)));
  const hasUserCoords = hasValidCoords(params.lat, params.lng);
  const radius =
    typeof params.radiusMiles === "number" && params.radiusMiles > 0
      ? params.radiusMiles
      : null;

  const publicSources = snapshot.sources.filter(isPublicReadySource);
  const dynamicSources = publicSources.filter(
    (s) => !isStaticPartnerDuplicate(s)
  );

  const dynamicGyms = dynamicSources.filter((s) => !isCollegeOrClinicSource(s));
  const dynamicClinics = dynamicSources.filter((s) =>
    isCollegeOrClinicSource(s)
  );

  // Collect all available states across public gyms + live partner/custom gyms
  const stateSet = new Set<string>();
  const partnerLocations = [
    ...LOCATIONS,
    ...snapshot.locations.filter((l) => !LOCATIONS.some((s) => s.id === l.id)),
  ];
  for (const loc of partnerLocations) {
    if (loc.state) stateSet.add(normalizeState(loc.state));
  }
  for (const s of publicSources) {
    if (s.state) stateSet.add(normalizeState(s.state));
  }
  const availableStates = Array.from(stateSet).sort();

  const pool = tab === "gyms" ? dynamicGyms : dynamicClinics;

  const scored: GymsPageItem[] = [];
  for (const src of pool) {
    if (stateFilter && normalizeState(src.state) !== stateFilter) continue;

    const srcListings = snapshot.listingsBySourceId.get(src.id) || [];

    if (parsedQuery.kind !== "empty") {
      const matched = matchesLocationOrTextQuery(parsedQuery, {
        gymName: src.gymName,
        city: src.city,
        state: src.state,
        address: src.address,
        extraText: srcListings.map(
          (l) => `${l.title} ${l.category} ${l.offeringType}`
        ),
      });
      if (!matched) continue;
    }

    const distanceMiles =
      hasUserCoords && hasValidCoords(src.lat, src.lng)
        ? getDistanceMiles(
            { lat: params.lat!, lng: params.lng! },
            { lat: src.lat, lng: src.lng }
          )
        : null;

    if (radius !== null && (distanceMiles === null || distanceMiles > radius)) {
      continue;
    }

    scored.push({
      source: src,
      listings: srcListings.slice(0, 20),
      totalListings: srcListings.length,
      distanceMiles,
    });
  }

  scored.sort((a, b) => {
    if (hasUserCoords) {
      const da = a.distanceMiles ?? 99999;
      const db = b.distanceMiles ?? 99999;
      if (da !== db) return da - db;
    }
    return a.source.gymName.localeCompare(b.source.gymName);
  });

  const totalFiltered = scored.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const startIdx = (page - 1) * pageSize;
  const items = scored.slice(startIdx, startIdx + pageSize);

  return {
    items,
    page,
    pageSize,
    totalFiltered,
    totalPages,
    hasMore: startIdx + pageSize < totalFiltered,
    gymsTotal: partnerLocations.length + dynamicGyms.length,
    clinicsTotal: dynamicClinics.length,
    availableStates,
  };
}

export interface BrowseGymGroup {
  sourceId: string;
  gymName: string;
  city: string;
  state: string;
  address: string;
  lat: number;
  lng: number;
  platform: ImportedListing["platform"];
  items: ImportedListing[];
  distanceMiles: number | null;
}

export interface BrowseMapPin {
  id: string;
  canonicalLocationId?: string;
  name: string;
  shortName: string;
  address: string;
  city: string;
  state: string;
  zip?: string;
  lat: number;
  lng: number;
  externalCount: number;
}

export interface BrowsePageResponse {
  groups: BrowseGymGroup[];
  page: number;
  pageSize: number;
  totalGroups: number;
  totalListings: number;
  totalPages: number;
  hasMore: boolean;
  availableStates: string[];
  mapPins?: BrowseMapPin[];
}

export interface BrowseQueryParams {
  q?: string;
  category?: string;
  type?: string;
  locationId?: string;
  state?: string;
  lat?: number;
  lng?: number;
  radiusMiles?: number;
  page?: number;
  pageSize?: number;
  includeMapPins?: boolean;
}

export async function queryBrowsePage(
  params: BrowseQueryParams = {}
): Promise<BrowsePageResponse> {
  const snapshot = await getCatalogSnapshot();
  const parsedQuery = parseSearchQuery(params.q || "");
  const category = (params.category || "").trim();
  const offeringType = (params.type || "").trim();
  const locationId = (params.locationId || "").trim();
  const stateFilter = normalizeState(params.state);
  const page = Math.max(1, Math.floor(params.page || 1));
  const pageSize = Math.min(50, Math.max(1, Math.floor(params.pageSize || 20)));
  const hasUserCoords = hasValidCoords(params.lat, params.lng);
  const radius =
    typeof params.radiusMiles === "number" && params.radiusMiles > 0
      ? params.radiusMiles
      : null;

  const sourceById = new Map<string, GymSource>();
  const stateSet = new Set<string>();
  for (const loc of LOCATIONS) {
    if (loc.state) stateSet.add(normalizeState(loc.state));
  }
  for (const src of snapshot.sources) {
    sourceById.set(src.id, src);
    if (isPublicReadySource(src) && src.state) {
      stateSet.add(normalizeState(src.state));
    }
  }

  const groupsMap = new Map<string, BrowseGymGroup>();
  let totalListings = 0;

  for (const item of snapshot.publishedListings) {
    const src = sourceById.get(item.sourceId);
    if (src && !isPublicReadySource(src)) continue;

    if (
      category &&
      !matchesSkillCategory(
        {
          category: item.category,
          title: item.title,
          gymName: src?.gymName || item.gymName,
          scheduleNote: item.scheduleNote,
        },
        category
      )
    ) {
      continue;
    }
    if (offeringType && item.offeringType !== offeringType) continue;
    if (stateFilter && normalizeState(item.state || src?.state) !== stateFilter) {
      continue;
    }
    if (locationId && !matchesExactLocationId(locationId, item.sourceId)) {
      continue;
    }
    if (parsedQuery.kind !== "empty") {
      const matched = matchesLocationOrTextQuery(parsedQuery, {
        gymName: src?.gymName || item.gymName,
        city: item.city || src?.city || "",
        state: item.state || src?.state || "",
        address: src?.address || item.address || "",
        extraText: [
          item.title,
          item.category,
          item.offeringType,
          item.coachLabel || "",
          item.scheduleNote || "",
        ],
      });
      if (!matched) continue;
    }

    const lat = src?.lat ?? 0;
    const lng = src?.lng ?? 0;
    const distanceMiles =
      hasUserCoords && hasValidCoords(lat, lng)
        ? getDistanceMiles({ lat: params.lat!, lng: params.lng! }, { lat, lng })
        : null;

    if (radius !== null && (distanceMiles === null || distanceMiles > radius)) {
      continue;
    }

    const key = item.sourceId || item.gymName.trim().toLowerCase();
    let grp = groupsMap.get(key);
    if (!grp) {
      grp = {
        sourceId: item.sourceId,
        gymName: src?.gymName || item.gymName,
        city: item.city || src?.city || "",
        state: item.state || src?.state || "",
        address: src?.address || item.address || "",
        lat,
        lng,
        platform: src?.platform || item.platform,
        items: [],
        distanceMiles,
      };
      groupsMap.set(key, grp);
    }
    grp.items.push(item);
    totalListings += 1;
  }

  const allGroups = Array.from(groupsMap.values());
  allGroups.sort((a, b) => {
    if (hasUserCoords) {
      const da = a.distanceMiles ?? 99999;
      const db = b.distanceMiles ?? 99999;
      if (da !== db) return da - db;
    }
    return a.gymName.localeCompare(b.gymName);
  });

  const totalGroups = allGroups.length;
  const totalPages = Math.max(1, Math.ceil(totalGroups / pageSize));
  const startIdx = (page - 1) * pageSize;
  const groups = allGroups.slice(startIdx, startIdx + pageSize);

  const response: BrowsePageResponse = {
    groups,
    page,
    pageSize,
    totalGroups,
    totalListings,
    totalPages,
    hasMore: startIdx + pageSize < totalGroups,
    availableStates: Array.from(stateSet).sort(),
  };

  if (params.includeMapPins) {
    response.mapPins = allGroups
      .filter((g) => hasValidCoords(g.lat, g.lng))
      .slice(0, 150)
      .map((g) => ({
        id: g.sourceId,
        canonicalLocationId: getCanonicalLocationId(g.sourceId),
        name: g.gymName,
        shortName: `${g.gymName} (${g.city}, ${g.state})`,
        address: g.address || `${g.city}, ${g.state}`,
        city: g.city,
        state: g.state,
        zip: extractZip5(g.address) || "",
        lat: g.lat,
        lng: g.lng,
        externalCount: g.items.length,
      }));
  }

  return response;
}
