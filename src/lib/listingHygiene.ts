const MONTH_MAP: Readonly<Record<string, number>> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sept: 8,
  sep: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

const MONTH_PATTERN =
  "(?:january|february|march|april|may|june|july|august|september|october|november|december|sept|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)";

const NON_OFFERING_PATTERNS: readonly RegExp[] = [
  /\b(?:liability\s+)?waivers?\b/i,
  /\btryout\s+(?:material|materials|info|information|packet|packets|form|forms)\b/i,
  /\bfight\s+song\b[\s\S]*\btryout\b/i,
];

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function inferYearForMonth(monthIndex: number, now: Date): number {
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const diff = monthIndex - currentMonth;
  // Example: if today is Dec (11) and month is Jan (0), diff = -11 -> treat as next year (Jan next year).
  // If today is Dec (11) and month is Oct (9) or Nov (10), diff = -2 / -1 -> treat as current year (expired).
  if (diff < -6) return currentYear + 1;
  // Example: if today is Jan (0) and month is Nov (10) or Dec (11), diff = +10 / +11 -> treat as previous year (expired).
  if (diff > 6) return currentYear - 1;
  return currentYear;
}

export function isNonOfferingTitle(
  title: string,
  externalUrl?: string
): boolean {
  const text = (title || "").trim();
  if (!text) return false;
  if (NON_OFFERING_PATTERNS.some((re) => re.test(text))) {
    return true;
  }
  if (externalUrl && /\bwaiver\b/i.test(externalUrl) && /\btryout\b/i.test(text)) {
    return true;
  }
  return false;
}

export function isExpiredDatedListing(
  title: string,
  externalUrl?: string,
  now: Date = new Date()
): boolean {
  const today = startOfDay(now);
  const text = (title || "").trim();

  // 1. Check date ranges like "NOVEMBER 29-JANUARY 9" or "May 5th - June 9th"
  // Always evaluate the END date of the range.
  const rangeRegex = new RegExp(
    `\\b(${MONTH_PATTERN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?\\s*[-–—to]+\\s*(${MONTH_PATTERN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?\\b`,
    "i"
  );
  const rangeMatch = text.match(rangeRegex);
  if (rangeMatch) {
    const startMonth = MONTH_MAP[rangeMatch[1].toLowerCase()];
    const endMonth = MONTH_MAP[rangeMatch[4].toLowerCase()];
    const endDay = Number(rangeMatch[5]);
    const explicitStartYear = rangeMatch[3] ? Number(rangeMatch[3]) : null;
    const explicitEndYear = rangeMatch[6] ? Number(rangeMatch[6]) : null;

    if (startMonth !== undefined && endMonth !== undefined && endDay >= 1 && endDay <= 31) {
      let endYear: number;
      if (explicitEndYear) {
        endYear = explicitEndYear;
      } else if (explicitStartYear) {
        endYear = endMonth < startMonth ? explicitStartYear + 1 : explicitStartYear;
      } else if (endMonth < startMonth) {
        // Cross-year range like "NOVEMBER 29-JANUARY 9"
        endYear = now.getMonth() >= startMonth ? now.getFullYear() + 1 : now.getFullYear();
      } else {
        endYear = inferYearForMonth(endMonth, now);
      }
      const endDate = new Date(endYear, endMonth, endDay);
      return endDate.getTime() < today.getTime();
    }
  }

  // 2. Check explicit full date with 4-digit year in title (e.g., "November 1, 2026" or "October 24 2026")
  const fullDateRegex = new RegExp(
    `\\b(${MONTH_PATTERN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d{2})\\b`,
    "i"
  );
  const fullDateMatch = text.match(fullDateRegex);
  if (fullDateMatch) {
    const m = MONTH_MAP[fullDateMatch[1].toLowerCase()];
    const d = Number(fullDateMatch[2]);
    const y = Number(fullDateMatch[3]);
    if (m !== undefined && d >= 1 && d <= 31) {
      return new Date(y, m, d).getTime() < today.getTime();
    }
  }

  // 3. Check compact date in URL like "November12026" (e.g., OUPomDanceClinicRegistrationNovember12026)
  if (externalUrl) {
    const urlDateRegex = new RegExp(
      `(${MONTH_PATTERN})(\\d{1,2})(20\\d{2})(?!\\d)`,
      "i"
    );
    const urlMatch = externalUrl.match(urlDateRegex);
    if (urlMatch) {
      const m = MONTH_MAP[urlMatch[1].toLowerCase()];
      const d = Number(urlMatch[2]);
      const y = Number(urlMatch[3]);
      if (m !== undefined && d >= 1 && d <= 31) {
        return new Date(y, m, d).getTime() < today.getTime();
      }
    }
  }

  // 4. Check yearless single month+day dates in title (e.g., "(October 24th)", "(November 8th)", "Nov 1st, ...")
  // Do NOT trigger on multi-year season strings like "2026 - 2027" or "2027-28" (they have no month+day).
  const singleDateRegex = new RegExp(
    `\\b(${MONTH_PATTERN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`,
    "i"
  );
  const singleMatch = text.match(singleDateRegex);
  if (singleMatch) {
    const m = MONTH_MAP[singleMatch[1].toLowerCase()];
    const d = Number(singleMatch[2]);
    if (m !== undefined && d >= 1 && d <= 31) {
      const y = inferYearForMonth(m, now);
      return new Date(y, m, d).getTime() < today.getTime();
    }
  }

  return false;
}

export function isListingPubliclyValid(
  item: { title: string; externalUrl?: string; status?: string },
  now: Date = new Date()
): boolean {
  if (item.status && item.status !== "published") return false;
  if (isNonOfferingTitle(item.title, item.externalUrl)) return false;
  if (isExpiredDatedListing(item.title, item.externalUrl, now)) return false;
  return true;
}

export function normalizeSpotsLabel(label?: string): string {
  if (!label) return "";
  return label.replace(/\b1\s+spots\s+open\b/gi, "1 spot open");
}
