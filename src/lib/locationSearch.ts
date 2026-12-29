import type { SkillCategory } from "./types";

export const US_STATES: Readonly<Record<string, string>> = {
  AL: "alabama",
  AK: "alaska",
  AZ: "arizona",
  AR: "arkansas",
  CA: "california",
  CO: "colorado",
  CT: "connecticut",
  DE: "delaware",
  DC: "district of columbia",
  FL: "florida",
  GA: "georgia",
  HI: "hawaii",
  ID: "idaho",
  IL: "illinois",
  IN: "indiana",
  IA: "iowa",
  KS: "kansas",
  KY: "kentucky",
  LA: "louisiana",
  ME: "maine",
  MD: "maryland",
  MA: "massachusetts",
  MI: "michigan",
  MN: "minnesota",
  MS: "mississippi",
  MO: "missouri",
  MT: "montana",
  NE: "nebraska",
  NV: "nevada",
  NH: "new hampshire",
  NJ: "new jersey",
  NM: "new mexico",
  NY: "new york",
  NC: "north carolina",
  ND: "north dakota",
  OH: "ohio",
  OK: "oklahoma",
  OR: "oregon",
  PA: "pennsylvania",
  RI: "rhode island",
  SC: "south carolina",
  SD: "south dakota",
  TN: "tennessee",
  TX: "texas",
  UT: "utah",
  VT: "vermont",
  VA: "virginia",
  WA: "washington",
  WV: "west virginia",
  WI: "wisconsin",
  WY: "wyoming",
};

const STATE_NAME_TO_CODE: Record<string, string> = {};
for (const [code, name] of Object.entries(US_STATES)) {
  STATE_NAME_TO_CODE[name] = code;
}

// Lowercase 2-letter codes that collide with common English words in no-comma text searches
const AMBIGUOUS_STATE_CODES = new Set([
  "IN",
  "OR",
  "ME",
  "HI",
  "OK",
  "OH",
  "LA",
  "DE",
  "MA",
  "ID",
  "AL",
]);

function normalizeText(raw?: string): string {
  return (raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeStateCode(raw?: string): string {
  const cleaned = (raw || "").trim();
  if (!cleaned) return "";
  const upper = cleaned.toUpperCase();
  if (upper in US_STATES) return upper;
  const norm = normalizeText(cleaned);
  return STATE_NAME_TO_CODE[norm] || "";
}

export function extractZip5(raw?: string): string | null {
  if (!raw) return null;
  const match = raw.match(/\b(\d{5})(?:-\d{4})?\b/);
  return match ? match[1] : null;
}

function extractStateFromAddress(address?: string): string {
  if (!address) return "";
  const match = address.match(/,\s*([A-Za-z]{2})\b(?:\s+\d{5}(?:-\d{4})?)?/);
  if (match) {
    const code = normalizeStateCode(match[1]);
    if (code) return code;
  }
  const trailingMatch = address.match(
    /\b([A-Za-z]{2})\s+\d{5}(?:-\d{4})?\s*$/
  );
  if (trailingMatch) {
    return normalizeStateCode(trailingMatch[1]);
  }
  return "";
}

export type ParsedSearchQuery =
  | { kind: "empty" }
  | {
      kind: "location";
      raw: string;
      city: string | null;
      state: string | null;
      zip: string | null;
      hasComma: boolean;
    }
  | { kind: "text"; raw: string; normalized: string; tokens: string[] };

export function parseSearchQuery(rawInput?: string): ParsedSearchQuery {
  const raw = (rawInput || "").trim();
  if (!raw) return { kind: "empty" };

  // 1. Pure ZIP code
  const pureZip = raw.match(/^(\d{5})(?:-\d{4})?$/);
  if (pureZip) {
    return {
      kind: "location",
      raw,
      city: null,
      state: null,
      zip: pureZip[1],
      hasComma: false,
    };
  }

  // 2. Pure state abbreviation or full state name
  const pureState = normalizeStateCode(raw);
  if (pureState) {
    return {
      kind: "location",
      raw,
      city: null,
      state: pureState,
      zip: null,
      hasComma: false,
    };
  }

  // 3. Comma-separated: "Morganville, NJ", "Morganville, New Jersey", "Morganville, NJ 07751", "Morganville, 07751"
  const lastCommaIdx = raw.lastIndexOf(",");
  if (lastCommaIdx > 0) {
    const left = raw.slice(0, lastCommaIdx).trim();
    const right = raw.slice(lastCommaIdx + 1).trim();
    const zipMatch = right.match(/\b(\d{5})(?:-\d{4})?\b/);
    const zip = zipMatch ? zipMatch[1] : null;
    const rightWithoutZip = zipMatch
      ? right.replace(zipMatch[0], " ").trim()
      : right;
    const state = rightWithoutZip ? normalizeStateCode(rightWithoutZip) : null;

    if (left && (state || zip) && (!rightWithoutZip || Boolean(state))) {
      return {
        kind: "location",
        raw,
        city: left,
        state: state || null,
        zip,
        hasComma: true,
      };
    }
  }

  // 4. Space-separated without comma: "Morganville NJ", "Frederick MD", "Morganville NJ 07751", "Jersey City New Jersey"
  let working = raw;
  let zip: string | null = null;
  const trailingZip = working.match(/\s+(\d{5})(?:-\d{4})?$/);
  if (trailingZip) {
    zip = trailingZip[1];
    working = working.slice(0, trailingZip.index).trim();
  }

  const words = working.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    // Try trailing 3-word, 2-word, then 1-word state name/code
    for (const span of [3, 2, 1]) {
      if (words.length <= span) continue;
      const tailRaw = words.slice(-span).join(" ");
      const candidateCode = normalizeStateCode(tailRaw);
      if (!candidateCode) continue;

      const isSingleShortToken = span === 1 && tailRaw.length === 2;
      const isAmbiguousLowercase =
        isSingleShortToken &&
        AMBIGUOUS_STATE_CODES.has(candidateCode) &&
        tailRaw !== tailRaw.toUpperCase() &&
        !zip;
      if (isAmbiguousLowercase) continue;

      const city = words.slice(0, -span).join(" ").replace(/,+$/, "").trim();
      if (city) {
        return {
          kind: "location",
          raw,
          city,
          state: candidateCode,
          zip,
          hasComma: false,
        };
      }
    }
  }

  if (zip && words.length >= 1) {
    return {
      kind: "location",
      raw,
      city: words.join(" ").replace(/,+$/, "").trim() || null,
      state: null,
      zip,
      hasComma: false,
    };
  }

  // 5. General city or free-text search
  const normalized = normalizeText(raw);
  const tokens = normalized ? normalized.split(" ").filter(Boolean) : [];
  if (tokens.length === 0) return { kind: "empty" };
  return { kind: "text", raw, normalized, tokens };
}

export interface LocationSearchCandidate {
  city?: string;
  state?: string;
  zip?: string;
  address?: string;
  county?: string;
  gymName?: string;
  extraText?: string[];
}

export function matchesLocationOrTextQuery(
  parsed: ParsedSearchQuery,
  candidate: LocationSearchCandidate
): boolean {
  if (parsed.kind === "empty") return true;

  const candState =
    normalizeStateCode(candidate.state) ||
    extractStateFromAddress(candidate.address);
  const candStateName = candState ? US_STATES[candState] : "";
  const candZip =
    extractZip5(candidate.zip) || extractZip5(candidate.address);

  if (parsed.kind === "location") {
    if (parsed.zip && candZip !== parsed.zip) return false;
    if (parsed.state && candState !== parsed.state) return false;
    if (parsed.city) {
      const normCityQuery = normalizeText(parsed.city);
      const cityHaystack = normalizeText(
        parsed.hasComma
          ? `${candidate.city || ""} ${candidate.county || ""} ${candidate.address || ""}`
          : `${candidate.city || ""} ${candidate.county || ""} ${candidate.address || ""} ${candidate.gymName || ""}`
      );
      if (!normCityQuery || !cityHaystack.includes(normCityQuery)) {
        return false;
      }
    }
    return true;
  }

  const haystack = normalizeText(
    [
      candidate.gymName || "",
      candidate.city || "",
      candidate.state || "",
      candStateName,
      candidate.zip || "",
      candidate.address || "",
      candidate.county || "",
      ...(candidate.extraText || []),
    ].join(" ")
  );

  return parsed.tokens.every((tok) => haystack.includes(tok));
}

// Exact ID mapping between founding partner gym locations and their synced GymSource IDs.
// Never match partner gyms by name prefix (e.g. "world cup ") — that leaks other branches.
export const PARTNER_LOCATION_SOURCE_IDS: Record<string, readonly string[]> = {
  "nj-premier-allstars": ["src_nj_premier_acuity"],
  "stingray-allstars-nj": ["src_stingray_iclasspro"],
  "world-cup-freehold": [
    "src_1797016282305_ycvb",
    "src_1797016083961_lyt8",
    "src_1797016271997_uh38",
  ],
};

const SOURCE_ID_TO_PARTNER_ID = new Map<string, string>();
for (const [partnerId, sourceIds] of Object.entries(
  PARTNER_LOCATION_SOURCE_IDS
)) {
  for (const srcId of sourceIds) {
    SOURCE_ID_TO_PARTNER_ID.set(srcId, partnerId);
  }
}

export function getCanonicalLocationId(id: string): string {
  return SOURCE_ID_TO_PARTNER_ID.get(id) || id;
}

export function isMappedPartnerSourceId(sourceId: string): boolean {
  return SOURCE_ID_TO_PARTNER_ID.has(sourceId);
}

export function matchesExactLocationId(
  filterLocationId: string,
  candidateLocationId: string
): boolean {
  if (!filterLocationId || !candidateLocationId) return false;
  if (filterLocationId === candidateLocationId) return true;
  return (
    getCanonicalLocationId(filterLocationId) ===
    getCanonicalLocationId(candidateLocationId)
  );
}

export interface CategoryCandidate {
  category?: string;
  title?: string;
  gymName?: string;
  scheduleNote?: string;
}

export function matchesSkillCategory(
  candidate: CategoryCandidate,
  selectedCategory: string
): boolean {
  if (!selectedCategory) return true;
  if (candidate.category === selectedCategory) return true;

  const title = candidate.title || "";
  const titleAndGym = `${title} ${candidate.gymName || ""}`;
  const titleAndNote = `${title} ${candidate.scheduleNote || ""}`;

  if (selectedCategory === "Jumps") {
    return /\bjumps?\b/i.test(title);
  }
  if (selectedCategory === "All-Girl & Group Stunting") {
    return /\ball[-\s]?girl\b|\bgroup\s*stunt|\b2[-\s]?man\b|\bbaskets?\b/i.test(
      titleAndGym
    );
  }
  if (selectedCategory === "Acro") {
    return /\bacro(?:bat(?:ic|ics)?)?\b/i.test(titleAndNote);
  }
  return false;
}

export const RELATED_SKILL_CATEGORIES: Record<SkillCategory, SkillCategory[]> = {
  Acro: ["Tumbling", "Flyer Training", "Jumps"],
  Jumps: ["Flyer Training", "Tumbling", "Strength & College Prep"],
  "All-Girl & Group Stunting": [
    "Coed Stunting",
    "Flyer Training",
    "Strength & College Prep",
  ],
  Tumbling: ["Jumps", "Strength & College Prep", "Flyer Training"],
  "Coed Stunting": [
    "All-Girl & Group Stunting",
    "Flyer Training",
    "Strength & College Prep",
  ],
  "Flyer Training": ["Jumps", "Coed Stunting", "All-Girl & Group Stunting"],
  "Strength & College Prep": [
    "Coed Stunting",
    "Tumbling",
    "All-Girl & Group Stunting",
  ],
};
