const STREET_SUFFIX_MAP: Readonly<Record<string, string>> = {
  street: "st",
  road: "rd",
  drive: "dr",
  avenue: "ave",
  boulevard: "blvd",
  court: "ct",
  lane: "ln",
  place: "pl",
  parkway: "pkwy",
  highway: "hwy",
  suite: "ste",
  circle: "cir",
  terrace: "ter",
  north: "n",
  south: "s",
  east: "e",
  west: "w",
};

const KNOWN_UPPERCASE_TOKENS = new Set([
  "NJ",
  "PA",
  "MD",
  "DE",
  "NY",
  "FL",
  "TX",
  "OH",
  "KY",
  "AL",
  "OK",
  "TSC",
  "UMDGC",
  "USF",
  "UCF",
  "NFINITE",
  "USA",
  "US",
  "SJS",
]);

const COMPOUND_SPLIT_REGEX =
  /(allstars|allstar|gymnastics|athletics|athletic|tumbling|tumble|cheerleading|cheer|central|northern|southern|jersey|devils|legacy|dream|chasers|alliance|center|titan|elite|stars|star|gym|nj$|pa$)/gi;

const COMPOUND_CANONICAL_MAP: Readonly<Record<string, string>> = {
  allstars: "All Stars",
  allstar: "All Star",
  nj: "NJ",
  pa: "PA",
};

const URL_NOISE_PATTERNS: readonly RegExp[] = [
  /\.(pdf|html?|php|aspx?)$/i,
  /\bblank\s+\d+\b/i,
  /\bservices\s+\d+\b/i,
  /\b(?:fall|spring|winter|summer)schedule\d*\b/i,
  /\bclasses\s+clinics\s+camps\b/i,
  /\bbook\s+online\b/i,
  /\brec\s+classes\b/i,
  /\bclass\s+menu(?:\s+schedule)?\b/i,
  /\bclass\s+schedule\b/i,
  /\bfreehold\s+cheer\s+classes\b/i,
  /\b2627[a-z0-9]+/i,
];

function normalizeAddressTokens(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\b(\d{5})-\d{4}\b/g, "$1")
    .replace(/[.,#]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((tok) => STREET_SUFFIX_MAP[tok] || tok)
    .join(" ");
}

/**
 * Produces a canonical street-address deduplication key.
 * Returns "" when no real street number is present so city-only entries never falsely collide.
 */
export function normalizeStreetAddressKey(
  address?: string,
  city?: string,
  state?: string
): string {
  const addrClean = (address || "").trim();
  if (!addrClean) return "";
  if (/^united states(?:,\s*us)?$/i.test(addrClean)) return "";
  if (!/\b\d{1,6}\s+[a-z]/i.test(addrClean)) return "";

  const normAddr = normalizeAddressTokens(addrClean);
  const normCity = normalizeAddressTokens(city || "");
  const normState = normalizeAddressTokens(state || "");

  const hasZipInAddress = /\b\d{5}\b/.test(normAddr);
  const parts = [normAddr];
  if (
    !hasZipInAddress &&
    normCity &&
    normCity !== "united states" &&
    !normAddr.includes(normCity)
  ) {
    parts.push(normCity);
  }
  if (normState && normState !== "us" && !new RegExp(`\\b${normState}\\b`).test(normAddr)) {
    parts.push(normState);
  }
  return parts.join(" ").trim();
}

export function looksLikeUrlDerivedGymName(name?: string): boolean {
  const trimmed = (name || "").trim();
  if (!trimmed) return false;
  if (URL_NOISE_PATTERNS.some((re) => re.test(trimmed))) return true;
  if (/\b(?:my|www)[a-z0-9]{6,}\b/i.test(trimmed)) return true;
  // Single concatenated word >= 15 letters (e.g. Centraljerseyallstars, Legacygymnasticsnj)
  if (!trimmed.includes(" ") && /^[A-Za-z0-9]{15,}$/.test(trimmed)) {
    return true;
  }
  return false;
}

function titleCaseToken(token: string): string {
  const upper = token.toUpperCase();
  if (KNOWN_UPPERCASE_TOKENS.has(upper)) return upper;
  if (token.length === 0) return token;
  return token[0].toUpperCase() + token.slice(1).toLowerCase();
}

export function cleanDerivedGymName(rawName: string, _sourceUrl?: string): string {
  const original = (rawName || "").trim();
  if (!original) return "Imported Gym Portal";
  if (!looksLikeUrlDerivedGymName(original)) return original;

  let cleaned = original
    .replace(/\.(pdf|html?|php|aspx?)$/i, "")
    .replace(/\bblank\s+\d+\b/gi, " ")
    .replace(/\bservices\s+\d+\b/gi, " ")
    .replace(/\b(?:fall|spring|winter|summer)schedule\d*\b/gi, " ")
    .replace(/\bclasses\s+clinics\s+camps\b/gi, " ")
    .replace(/\bbook\s+online\b/gi, " ")
    .replace(/\brec\s+classes\b/gi, " ")
    .replace(/\bclass\s+menu(?:\s+schedule)?\b/gi, " ")
    .replace(/\bclass\s+schedule\b/gi, " ")
    .replace(/\bfreehold\s+cheer\s+classes\b/gi, " ")
    .replace(/\b2627[a-z0-9]+\b/gi, " ")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Split long single-word concatenated domain slugs in one pass (no re-matching)
  const words = cleaned.split(" ").flatMap((w) => {
    if (w.length >= 10 && /^[A-Za-z]+$/.test(w)) {
      const base = w.replace(/^my(?=[a-z])/i, "");
      const split = base.replace(COMPOUND_SPLIT_REGEX, (match) => {
        const lower = match.toLowerCase();
        return ` ${COMPOUND_CANONICAL_MAP[lower] || match} `;
      });
      const parts = split.split(/\s+/).filter(Boolean);
      if (parts.length > 1) return parts;
    }
    return [w];
  });

  cleaned = words
    .map(titleCaseToken)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned || original;
}
