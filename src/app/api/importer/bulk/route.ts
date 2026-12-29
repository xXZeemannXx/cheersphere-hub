import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import {
  dbListGymSources,
  dbListImportedListings,
  dbUpsertGymSource,
  dbUpsertImportedListings,
} from "@/lib/supabaseDb";
import { detectPlatformFromUrl, geocodeLocation } from "@/lib/importer";
import {
  cleanDerivedGymName,
  looksLikeUrlDerivedGymName,
  normalizeStreetAddressKey,
} from "@/lib/importerHygiene";
import {
  isExpiredDatedListing,
  isNonOfferingTitle,
  normalizeSpotsLabel,
} from "@/lib/listingHygiene";
import {
  ExternalPlatform,
  GymSource,
  ImportedListing,
  OfferingType,
  SkillCategory,
} from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_SOURCES_PER_BATCH = 250;
const MAX_LISTINGS_PER_BATCH = 2500;

interface BulkSourceInput {
  id?: string;
  gymName?: string;
  sourceUrl?: string;
  extraUrls?: string[];
  platform?: string;
  city?: string;
  state?: string;
  country?: string;
  address?: string;
  status?: string;
  autoPublish?: boolean;
  lastSyncedAt?: string;
  listingCount?: number;
}

interface BulkListingInput {
  id?: string;
  sourceId?: string;
  gymName?: string;
  title?: string;
  offeringType?: string;
  category?: string | null;
  level?: string;
  platform?: string;
  externalUrl?: string;
  city?: string;
  state?: string;
  address?: string;
  priceCents?: number;
  priceLabel?: string;
  scheduleNote?: string;
  durationLabel?: string;
  coachLabel?: string;
  lastSyncedAt?: string;
  status?: string;
  aiVerdict?: string;
  autoPublish?: boolean;
  aiClassification?: {
    kind?: string;
    skill?: string;
    display_title?: string;
  };
  details?: {
    types?: string[];
    registration_url?: string;
    source_url?: string;
    location?: string;
    ages?: string;
  };
}

interface BulkPayload {
  schemaVersion?: number;
  autoPublish?: boolean;
  dryRun?: boolean;
  sources?: BulkSourceInput[];
  listings?: BulkListingInput[];
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function authorizeBulkRequest(
  request: NextRequest
): Promise<{ ok: true; method: "api_key" | "admin_jwt" } | { ok: false; status: number; error: string }> {
  const expectedKey = process.env.IMPORTER_API_KEY?.trim();
  const authHeader = request.headers.get("authorization") || "";
  const xApiKey = request.headers.get("x-api-key")?.trim() || "";
  const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";

  const providedKey = xApiKey || bearerToken;
  if (expectedKey && providedKey && constantTimeEquals(providedKey, expectedKey)) {
    return { ok: true, method: "api_key" };
  }

  // Fallback: allow signed-in Owner/Admin JWT
  if (bearerToken) {
    const auth = await verifyRequestUser(request);
    if (auth.ok && auth.isAdmin) {
      return { ok: true, method: "admin_jwt" };
    }
  }

  return {
    ok: false,
    status: 401,
    error: "Unauthorized: valid IMPORTER_API_KEY bearer token or Admin session required.",
  };
}

function normalizeUrl(raw?: string): string {
  if (!raw) return "";
  try {
    const u = new URL(raw.trim());
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    const path = u.pathname.replace(/\/+$/, "");
    return `${host}${path}`.toLowerCase();
  } catch {
    return raw.trim().toLowerCase().replace(/\/+$/, "");
  }
}

function normalizeText(raw?: string | null): string {
  return (raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanAddress(raw?: string | null): string {
  return (raw || "")
    .replace(/\s*[•·]\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasMissingLocation(city?: string, state?: string): boolean {
  const c = (city || "").trim().toLowerCase();
  const s = (state || "").trim().toUpperCase();
  return !c || c === "united states" || !s || s === "US";
}

function hasRealStreetAddress(address?: string): boolean {
  const a = cleanAddress(address);
  if (!a) return false;
  if (/^united states$/i.test(a)) return false;
  // Street address typically starts with a street number or contains a ZIP code
  return /\d{1,5}\s+[a-z0-9]/i.test(a) || /\b\d{5}(?:-\d{4})?\b/.test(a);
}

const VALID_PLATFORMS: ExternalPlatform[] = [
  "acuity",
  "iclasspro",
  "jackrabbit",
  "gomotion",
  "linktree",
  "custom",
];

function resolvePlatform(raw?: string, url?: string): ExternalPlatform {
  const lowered = (raw || "").trim().toLowerCase() as ExternalPlatform;
  if (VALID_PLATFORMS.includes(lowered)) return lowered;
  if (url) return detectPlatformFromUrl(url);
  return "custom";
}

function resolveOfferingType(
  raw?: string,
  aiKind?: string,
  title?: string
): OfferingType {
  const combined = `${raw || ""} ${aiKind || ""} ${title || ""}`.toLowerCase();
  if (combined.includes("rental") || combined.includes("floor space")) {
    return "Gym Rental";
  }
  if (combined.includes("private") || combined.includes("1-on-1")) {
    return "Private Lesson";
  }
  if (
    combined.includes("clinic") ||
    combined.includes("camp") ||
    combined.includes("open gym")
  ) {
    return "Clinic & Open Gym";
  }
  return "Class & Team";
}

const VALID_CATEGORIES: SkillCategory[] = [
  "Tumbling",
  "Coed Stunting",
  "All-Girl & Group Stunting",
  "Jumps",
  "Flyer Training",
  "Acro",
  "Strength & College Prep",
];

function resolveSkillCategory(listing: BulkListingInput): SkillCategory {
  const direct = (listing.category || "").trim() as SkillCategory;
  if (VALID_CATEGORIES.includes(direct)) return direct;

  const haystack = [
    listing.category,
    listing.aiClassification?.skill,
    ...(listing.details?.types || []),
    listing.title,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (haystack.includes("coed")) return "Coed Stunting";
  if (haystack.includes("flyer") || haystack.includes("stretch") || haystack.includes("flex")) {
    return "Flyer Training";
  }
  if (haystack.includes("jump")) return "Jumps";
  if (haystack.includes("acro")) return "Acro";
  if (
    haystack.includes("college") ||
    haystack.includes("strength") ||
    haystack.includes("conditioning") ||
    haystack.includes("tryout")
  ) {
    return "Strength & College Prep";
  }
  if (
    haystack.includes("stunt") ||
    haystack.includes("cheerleading") ||
    haystack.includes("all-star") ||
    haystack.includes("allstar") ||
    haystack.includes("rec cheer")
  ) {
    return "All-Girl & Group Stunting";
  }
  return "Tumbling";
}

function parseTime12hToMinutes(timeStr: string): number | null {
  const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const ap = m[3].toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  return h * 60 + min;
}

function inferDurationLabel(durationLabel?: string, scheduleNote?: string): string {
  const cleaned = (durationLabel || "").trim();
  if (cleaned) return cleaned;
  if (scheduleNote) {
    const m = scheduleNote.match(
      /(\d{1,2}:\d{2}\s*[ap]m)\s*[–-]\s*(\d{1,2}:\d{2}\s*[ap]m)/i
    );
    if (m) {
      const start = parseTime12hToMinutes(m[1]);
      const end = parseTime12hToMinutes(m[2]);
      if (start !== null && end !== null && end > start && end - start <= 360) {
        return `${end - start} min`;
      }
    }
  }
  return "60 min";
}

function makeListingDedupeKey(
  sourceId: string,
  title: string,
  scheduleNote?: string,
  externalUrl?: string
): string {
  return [
    sourceId,
    normalizeText(title),
    normalizeText(scheduleNote),
    normalizeUrl(externalUrl),
  ].join("|");
}

export async function POST(request: NextRequest) {
  try {
    const auth = await authorizeBulkRequest(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(request.url);
    const body = (await request.json()) as BulkPayload;
    const dryRun =
      searchParams.get("dryRun") === "true" || body.dryRun === true;
    const defaultAutoPublish = Boolean(body.autoPublish);

    const incomingSources = Array.isArray(body.sources) ? body.sources : [];
    const incomingListings = Array.isArray(body.listings) ? body.listings : [];

    if (incomingSources.length === 0 && incomingListings.length === 0) {
      return NextResponse.json(
        { error: "Payload must include at least one source or listing." },
        { status: 400 }
      );
    }

    if (
      incomingSources.length > MAX_SOURCES_PER_BATCH ||
      incomingListings.length > MAX_LISTINGS_PER_BATCH
    ) {
      return NextResponse.json(
        {
          error: `Batch too large. Send at most ${MAX_SOURCES_PER_BATCH} sources and ${MAX_LISTINGS_PER_BATCH} listings per request.`,
        },
        { status: 413 }
      );
    }

    const [existingSources, existingListings] = await Promise.all([
      dbListGymSources(),
      dbListImportedListings(true),
    ]);

    // Build fast lookup indexes for existing gyms
    const sourceById = new Map<string, GymSource>();
    const sourceByUrl = new Map<string, GymSource>();
    const sourceByNameCity = new Map<string, GymSource>();
    const sourceByAddress = new Map<string, GymSource>();

    const indexSource = (s: GymSource) => {
      sourceById.set(s.id, s);
      const normPrimary = normalizeUrl(s.sourceUrl);
      if (normPrimary) sourceByUrl.set(normPrimary, s);
      for (const extra of s.extraUrls || []) {
        const normExtra = normalizeUrl(extra);
        if (normExtra) sourceByUrl.set(normExtra, s);
      }
      const nameKey = `${normalizeText(s.gymName)}|${normalizeText(
        s.city
      )}|${normalizeText(s.state)}`;
      if (s.gymName && s.city) sourceByNameCity.set(nameKey, s);
      const addrKey = normalizeStreetAddressKey(s.address, s.city, s.state);
      if (addrKey) sourceByAddress.set(addrKey, s);
    };
    existingSources.forEach(indexSource);

    // Group incoming listings by incoming sourceId so we can backfill missing addresses & portal URLs
    const listingsByIncomingSourceId = new Map<string, BulkListingInput[]>();
    for (const lst of incomingListings) {
      if (!lst.sourceId) continue;
      const arr = listingsByIncomingSourceId.get(lst.sourceId) || [];
      arr.push(lst);
      listingsByIncomingSourceId.set(lst.sourceId, arr);
    }

    const nowIso = new Date().toISOString();
    const geocodeCache = new Map<string, { lat: number; lng: number }>();
    const incomingToCanonicalSourceId = new Map<string, string>();
    const sourcesToUpsert: GymSource[] = [];
    const warnings: string[] = [];

    let sourcesCreated = 0;
    let sourcesUpdated = 0;
    let sourcesNeedsReview = 0;

    for (const raw of incomingSources) {
      const gymName = (raw.gymName || "").trim();
      const sourceUrl = (raw.sourceUrl || "").trim();
      if (!gymName || !sourceUrl) {
        warnings.push(
          `Skipped source missing gymName or sourceUrl (id: ${raw.id || "none"})`
        );
        continue;
      }

      const childListings = raw.id
        ? listingsByIncomingSourceId.get(raw.id) || []
        : [];

      // Backfill street address from child listings when source.address is empty
      let resolvedAddress = cleanAddress(raw.address);
      if (!hasRealStreetAddress(resolvedAddress)) {
        const listingAddr = childListings
          .map((l) => cleanAddress(l.address || l.details?.location))
          .find((a) => hasRealStreetAddress(a));
        if (listingAddr) resolvedAddress = listingAddr;
      }

      const city = (raw.city || childListings[0]?.city || "").trim();
      const state = (raw.state || childListings[0]?.state || "").trim().toUpperCase();
      if (!resolvedAddress && city && state) {
        resolvedAddress = `${city}, ${state}`;
      }

      // Collect portal URLs from child listings (e.g., iClassPro portal linked from main site)
      const discoveredExtraUrls = new Set<string>();
      const primaryNorm = normalizeUrl(sourceUrl);
      for (const u of raw.extraUrls || []) {
        if (u && normalizeUrl(u) !== primaryNorm) discoveredExtraUrls.add(u.trim());
      }
      for (const l of childListings) {
        const candidateUrl = (
          l.externalUrl ||
          l.details?.registration_url ||
          l.details?.source_url ||
          ""
        ).trim();
        if (candidateUrl && normalizeUrl(candidateUrl) !== primaryNorm) {
          discoveredExtraUrls.add(candidateUrl);
        }
      }

      // Dedupe against existing sources
      let existing =
        (raw.id ? sourceById.get(raw.id) : undefined) ||
        sourceByUrl.get(primaryNorm);
      if (!existing) {
        for (const extra of discoveredExtraUrls) {
          const hit = sourceByUrl.get(normalizeUrl(extra));
          if (hit) {
            existing = hit;
            break;
          }
        }
      }
      if (!existing && city) {
        existing = sourceByNameCity.get(
          `${normalizeText(gymName)}|${normalizeText(city)}|${normalizeText(state)}`
        );
      }
      if (!existing) {
        const addrKey = normalizeStreetAddressKey(resolvedAddress, city, state);
        if (addrKey) existing = sourceByAddress.get(addrKey);
      }

      const canonicalId =
        existing?.id ||
        raw.id?.trim() ||
        `src_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;

      if (raw.id) incomingToCanonicalSourceId.set(raw.id, canonicalId);

      // Merge extraUrls while preserving existing manual links
      const mergedExtras = Array.from(
        new Set([...(existing?.extraUrls || []), ...discoveredExtraUrls])
      ).filter((u) => normalizeUrl(u) !== normalizeUrl(existing?.sourceUrl || sourceUrl));

      const finalCity = existing?.city && !hasMissingLocation(existing.city, existing.state)
        ? existing.city
        : city || "United States";
      const finalState = existing?.state && !hasMissingLocation(existing.city, existing.state)
        ? existing.state
        : state || "US";
      const finalAddress =
        existing?.address && hasRealStreetAddress(existing.address)
          ? existing.address
          : resolvedAddress || `${finalCity}, ${finalState}`;

      const missingAddr =
        hasMissingLocation(finalCity, finalState) ||
        !hasRealStreetAddress(finalAddress);

      // Geocode only when needed (and cache per city|state in this batch)
      let lat = existing?.lat || 0;
      let lng = existing?.lng || 0;
      const needsGeo =
        !dryRun &&
        !hasMissingLocation(finalCity, finalState) &&
        (!existing ||
          existing.lat === 0 ||
          normalizeText(existing.city) !== normalizeText(finalCity) ||
          normalizeText(existing.state) !== normalizeText(finalState));

      if (needsGeo) {
        const geoKey = `${finalCity.toLowerCase()}|${finalState.toLowerCase()}`;
        const cached = geocodeCache.get(geoKey);
        if (cached) {
          lat = cached.lat;
          lng = cached.lng;
        } else {
          const coords = await geocodeLocation(finalCity, finalState);
          lat = coords.lat;
          lng = coords.lng;
          geocodeCache.set(geoKey, coords);
        }
      }

      const sourceAutoPublish =
        raw.autoPublish !== undefined
          ? Boolean(raw.autoPublish)
          : existing?.autoPublish ?? defaultAutoPublish;

      const resolvedStatus: GymSource["status"] = missingAddr
        ? "needs_review"
        : sourceAutoPublish
        ? "active"
        : existing?.status === "active"
        ? "active"
        : "needs_review";

      if (resolvedStatus === "needs_review") sourcesNeedsReview += 1;
      if (existing) sourcesUpdated += 1;
      else sourcesCreated += 1;

      const cleanedGymName = looksLikeUrlDerivedGymName(gymName)
        ? cleanDerivedGymName(gymName, sourceUrl)
        : gymName;

      const mergedSource: GymSource = {
        id: canonicalId,
        gymName: existing?.gymName || cleanedGymName,
        city: finalCity,
        state: finalState,
        address: finalAddress,
        lat,
        lng,
        platform: resolvePlatform(raw.platform, sourceUrl),
        sourceUrl: existing?.sourceUrl || sourceUrl,
        extraUrls: mergedExtras.length > 0 ? mergedExtras : undefined,
        autoPublish: sourceAutoPublish,
        status: resolvedStatus,
        lastSyncedAt: raw.lastSyncedAt || nowIso,
        listingCount: Math.max(
          existing?.listingCount || 0,
          childListings.length || raw.listingCount || 0
        ),
        lastSyncSummary: missingAddr
          ? "Bulk AI import · Missing street address (held for review)"
          : `Bulk AI import · ${childListings.length} listing${
              childListings.length === 1 ? "" : "s"
            } synced`,
      };

      sourcesToUpsert.push(mergedSource);
      indexSource(mergedSource);
    }

    // Index existing listings for deduplication
    const existingListingById = new Map<string, ImportedListing>();
    const existingListingByKey = new Map<string, ImportedListing>();
    for (const l of existingListings) {
      existingListingById.set(l.id, l);
      existingListingByKey.set(
        makeListingDedupeKey(l.sourceId, l.title, l.scheduleNote, l.externalUrl),
        l
      );
    }

    const listingsToUpsert: ImportedListing[] = [];
    let listingsCreated = 0;
    let listingsUpdated = 0;
    let listingsSkipped = 0;
    let listingsPublished = 0;
    let listingsPendingReview = 0;

    for (const raw of incomingListings) {
      // Skip explicitly rejected/unsupported AI items
      if (
        raw.aiVerdict &&
        raw.aiVerdict.toLowerCase() !== "supported"
      ) {
        listingsSkipped += 1;
        continue;
      }
      if (
        raw.status &&
        !["accepted", "published", "pending_review"].includes(
          raw.status.toLowerCase()
        )
      ) {
        listingsSkipped += 1;
        continue;
      }

      const title = (
        raw.aiClassification?.display_title ||
        raw.title ||
        ""
      ).trim();
      const externalUrl = (
        raw.externalUrl ||
        raw.details?.registration_url ||
        raw.details?.source_url ||
        ""
      ).trim();

      if (!title || !externalUrl) {
        listingsSkipped += 1;
        warnings.push(
          `Skipped listing missing title or externalUrl (id: ${raw.id || "none"})`
        );
        continue;
      }

      if (
        isNonOfferingTitle(title, externalUrl) ||
        isExpiredDatedListing(title, externalUrl)
      ) {
        listingsSkipped += 1;
        continue;
      }

      // Resolve parent GymSource
      let canonicalSourceId = raw.sourceId
        ? incomingToCanonicalSourceId.get(raw.sourceId) || raw.sourceId
        : "";
      let parentSource = canonicalSourceId
        ? sourceById.get(canonicalSourceId)
        : undefined;

      if (!parentSource && raw.gymName && raw.city) {
        parentSource = sourceByNameCity.get(
          `${normalizeText(raw.gymName)}|${normalizeText(
            raw.city
          )}|${normalizeText(raw.state)}`
        );
        if (parentSource) canonicalSourceId = parentSource.id;
      }

      if (!parentSource) {
        parentSource = sourceByUrl.get(normalizeUrl(externalUrl));
        if (parentSource) canonicalSourceId = parentSource.id;
      }

      if (!canonicalSourceId) {
        listingsSkipped += 1;
        warnings.push(
          `Skipped listing "${title}" — could not match sourceId "${raw.sourceId || ""}"`
        );
        continue;
      }

      const scheduleNote = (raw.scheduleNote || "").trim() || undefined;
      const dedupeKey = makeListingDedupeKey(
        canonicalSourceId,
        title,
        scheduleNote,
        externalUrl
      );
      const existingListing =
        (raw.id ? existingListingById.get(raw.id) : undefined) ||
        existingListingByKey.get(dedupeKey);

      const listingAddress =
        cleanAddress(raw.address || raw.details?.location) ||
        parentSource?.address ||
        `${raw.city || parentSource?.city || "United States"}, ${
          raw.state || parentSource?.state || "US"
        }`;

      const canPublish =
        Boolean(raw.autoPublish ?? parentSource?.autoPublish ?? defaultAutoPublish) &&
        parentSource?.status !== "needs_review" &&
        hasRealStreetAddress(listingAddress);

      // Preserve already-published or manually-hidden status on updates
      const resolvedStatus: ImportedListing["status"] =
        existingListing?.status === "hidden"
          ? "hidden"
          : existingListing?.status === "published" || canPublish
          ? "published"
          : "pending_review";

      if (resolvedStatus === "published") listingsPublished += 1;
      else if (resolvedStatus === "pending_review") listingsPendingReview += 1;

      if (existingListing) listingsUpdated += 1;
      else listingsCreated += 1;

      const levelText = [
        (raw.level || "").trim(),
        (raw.details?.ages || "").trim(),
      ]
        .filter(Boolean)
        .join(" · ");

      const built: ImportedListing = {
        id:
          existingListing?.id ||
          raw.id?.trim() ||
          `lst_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`,
        sourceId: canonicalSourceId,
        gymName: parentSource?.gymName || (raw.gymName || "").trim(),
        city: (raw.city || parentSource?.city || "United States").trim(),
        state: (raw.state || parentSource?.state || "US").trim().toUpperCase(),
        address: listingAddress,
        platform: resolvePlatform(raw.platform, externalUrl),
        title,
        offeringType: resolveOfferingType(
          raw.offeringType,
          raw.aiClassification?.kind,
          title
        ),
        category: resolveSkillCategory(raw),
        coachLabel: (raw.coachLabel || "").trim() || undefined,
        durationLabel: inferDurationLabel(raw.durationLabel, scheduleNote),
        priceCents:
          typeof raw.priceCents === "number" ? raw.priceCents : existingListing?.priceCents,
        priceLabel: normalizeSpotsLabel((raw.priceLabel || "").trim() || "See portal"),
        scheduleNote,
        level: levelText || "All Levels",
        externalUrl,
        lastSyncedAt: raw.lastSyncedAt || nowIso,
        status: resolvedStatus,
      };

      listingsToUpsert.push(built);
      existingListingById.set(built.id, built);
      existingListingByKey.set(dedupeKey, built);
    }

    if (!dryRun) {
      // Write sources in parallel chunks of 10, then bulk-upsert all listings in chunks of 200
      for (let i = 0; i < sourcesToUpsert.length; i += 10) {
        const chunk = sourcesToUpsert.slice(i, i + 10);
        await Promise.all(chunk.map((src) => dbUpsertGymSource(src)));
      }
      for (let i = 0; i < listingsToUpsert.length; i += 200) {
        const chunk = listingsToUpsert.slice(i, i + 200);
        await dbUpsertImportedListings(chunk);
      }
    }

    return NextResponse.json({
      ok: true,
      dryRun,
      authMethod: auth.method,
      summary: {
        sourcesReceived: incomingSources.length,
        sourcesCreated,
        sourcesUpdated,
        sourcesNeedsReview,
        listingsReceived: incomingListings.length,
        listingsCreated,
        listingsUpdated,
        listingsSkipped,
        listingsPublished,
        listingsPendingReview,
      },
      warnings: warnings.slice(0, 20),
    });
  } catch (err) {
    console.error("Bulk importer error:", err);
    return NextResponse.json(
      { error: "Unable to process bulk import payload." },
      { status: 500 }
    );
  }
}
