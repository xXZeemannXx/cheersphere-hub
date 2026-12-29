export interface ExternalBusyBlock {
  date: string; // YYYY-MM-DD
  startMin: number; // minutes since midnight (0..1440)
  endMin: number; // minutes since midnight (0..1440)
  summary?: string;
  allDay?: boolean;
}

function unescapeIcsText(raw: string): string {
  return raw
    .replace(/\\n|\\N/g, " ")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

const icsCache = new Map<
  string,
  { fetchedAt: number; blocks: ExternalBusyBlock[] }
>();
const CACHE_TTL_MS = 2 * 60 * 1000; // 2 minutes

function parseIcsDateValue(raw: string): {
  date: string;
  minutes: number;
  allDay: boolean;
} | null {
  const clean = raw.trim();
  // All-day format: YYYYMMDD
  if (/^\d{8}$/.test(clean)) {
    const yyyy = clean.slice(0, 4);
    const mm = clean.slice(4, 6);
    const dd = clean.slice(6, 8);
    return { date: `${yyyy}-${mm}-${dd}`, minutes: 0, allDay: true };
  }

  // Date-time format: YYYYMMDDTHHMMSS(Z)?
  const m = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})\d{0,2}(Z)?$/);
  if (!m) return null;
  const [, yyyy, mm, dd, hh, min, isUtc] = m;

  if (isUtc) {
    // Convert UTC to America/New_York
    const utcDate = new Date(
      Date.UTC(
        Number(yyyy),
        Number(mm) - 1,
        Number(dd),
        Number(hh),
        Number(min)
      )
    );
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(utcDate);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
    const hNum = Number(get("hour")) % 24;
    const mNum = Number(get("minute"));
    return {
      date: `${get("year")}-${get("month")}-${get("day")}`,
      minutes: hNum * 60 + mNum,
      allDay: false,
    };
  }

  return {
    date: `${yyyy}-${mm}-${dd}`,
    minutes: Number(hh) * 60 + Number(min),
    allDay: false,
  };
}

export function normalizeIcsUrl(raw?: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (/^webcal:\/\//i.test(trimmed)) {
    return trimmed.replace(/^webcal:\/\//i, "https://");
  }
  return trimmed;
}

const ICS_DAY_MAP: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

export function parseIcsBusyBlocks(icsText: string): ExternalBusyBlock[] {
  // Unfold RFC 5545 folded lines
  const unfolded = icsText.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);

  const today = new Date();
  const windowStart = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 1)
  );
  const windowEnd = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 90)
  );

  const blocks: ExternalBusyBlock[] = [];
  let inEvent = false;
  let dtStartRaw = "";
  let dtEndRaw = "";
  let status = "";
  let transp = "";
  let rruleRaw = "";
  let summary = "";

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      inEvent = true;
      dtStartRaw = "";
      dtEndRaw = "";
      status = "";
      transp = "";
      rruleRaw = "";
      summary = "";
      continue;
    }
    if (line === "END:VEVENT") {
      inEvent = false;
      if (status.toUpperCase() === "CANCELLED" || !dtStartRaw) continue;
      // Respect Google/Apple "Free" events (TRANSP:TRANSPARENT) so holidays/reminders don't block lessons
      if (transp.toUpperCase() === "TRANSPARENT") continue;

      const start = parseIcsDateValue(dtStartRaw);
      const end = dtEndRaw ? parseIcsDateValue(dtEndRaw) : null;
      if (!start) continue;

      if (start.allDay) {
        // Expand multi-day all-day ranges (RFC 5545 DTEND is exclusive)
        const [sy, sm, sd] = start.date.split("-").map(Number);
        const cur = new Date(Date.UTC(sy, sm - 1, sd));
        let endUtc: Date | null = null;
        if (end?.allDay && end.date > start.date) {
          const [ey, em, ed] = end.date.split("-").map(Number);
          endUtc = new Date(Date.UTC(ey, em - 1, ed));
        }
        let guard = 0;
        do {
          const iso = `${cur.getUTCFullYear()}-${String(
            cur.getUTCMonth() + 1
          ).padStart(2, "0")}-${String(cur.getUTCDate()).padStart(2, "0")}`;
          blocks.push({
            date: iso,
            startMin: 0,
            endMin: 24 * 60,
            allDay: true,
            summary: summary || undefined,
          });
          cur.setUTCDate(cur.getUTCDate() + 1);
          guard += 1;
        } while (endUtc && cur < endUtc && guard < 31);
      } else {
        const endMin =
          end && end.date === start.date
            ? Math.max(end.minutes, start.minutes + 15)
            : Math.min(24 * 60, start.minutes + 60);
        blocks.push({
          date: start.date,
          startMin: start.minutes,
          endMin,
          allDay: false,
          summary: summary || undefined,
        });

        // Expand weekly recurring events into the active [today-1d .. today+65d] window
        // even if the series originally started months or years ago!
        if (rruleRaw && /FREQ=WEEKLY/i.test(rruleRaw)) {
          const intervalM = rruleRaw.match(/INTERVAL=(\d+)/i);
          const countM = rruleRaw.match(/COUNT=(\d+)/i);
          const untilM = rruleRaw.match(/UNTIL=(\d{8})/i);
          const byDayM = rruleRaw.match(/BYDAY=([A-Z,]+)/i);
          const intervalWeeks = Math.max(1, Number(intervalM?.[1] || 1));
          const maxCount = countM ? Number(countM[1]) : null;
          const untilIso = untilM
            ? `${untilM[1].slice(0, 4)}-${untilM[1].slice(4, 6)}-${untilM[1].slice(6, 8)}`
            : null;

          const [sy, sm, sd] = start.date.split("-").map(Number);
          const seriesStart = new Date(Date.UTC(sy, sm - 1, sd));
          const targetDays = byDayM
            ? byDayM[1]
                .split(",")
                .map((d) => ICS_DAY_MAP[d.trim()])
                .filter((d): d is number => d !== undefined)
            : [seriesStart.getUTCDay()];

          // Walk week-by-week from seriesStart; skip emitting past weeks before windowStart
          const msPerWeek = 7 * 24 * 60 * 60 * 1000;
          const startWeekIndex =
            seriesStart < windowStart
              ? Math.max(
                  0,
                  Math.floor(
                    (windowStart.getTime() - seriesStart.getTime()) /
                      (intervalWeeks * msPerWeek)
                  )
                )
              : 0;

          let emittedCount = 1; // original DTSTART counts as occurrence 1
          for (let w = startWeekIndex; w < startWeekIndex + 16; w++) {
            const weekAnchor = new Date(
              seriesStart.getTime() + w * intervalWeeks * msPerWeek
            );
            if (weekAnchor > windowEnd) break;
            const anchorDow = weekAnchor.getUTCDay();
            for (const dow of targetDays) {
              const occDate = new Date(weekAnchor.getTime());
              occDate.setUTCDate(weekAnchor.getUTCDate() + (dow - anchorDow));
              if (occDate <= seriesStart) continue;
              if (occDate > windowEnd) continue;
              const iso = `${occDate.getUTCFullYear()}-${String(
                occDate.getUTCMonth() + 1
              ).padStart(2, "0")}-${String(occDate.getUTCDate()).padStart(
                2,
                "0"
              )}`;
              if (untilIso && iso > untilIso) continue;
              if (maxCount && emittedCount >= maxCount) break;
              emittedCount += 1;
              if (occDate >= windowStart) {
                blocks.push({
                  date: iso,
                  startMin: start.minutes,
                  endMin,
                  allDay: false,
                  summary: summary || undefined,
                });
              }
            }
          }
        }
      }
      continue;
    }

    if (!inEvent) continue;
    if (line.startsWith("DTSTART")) {
      const idx = line.indexOf(":");
      if (idx !== -1) dtStartRaw = line.slice(idx + 1);
    } else if (line.startsWith("DTEND")) {
      const idx = line.indexOf(":");
      if (idx !== -1) dtEndRaw = line.slice(idx + 1);
    } else if (line.startsWith("STATUS:")) {
      status = line.slice(7).trim();
    } else if (line.startsWith("TRANSP:")) {
      transp = line.slice(7).trim();
    } else if (line.startsWith("RRULE:")) {
      rruleRaw = line.slice(6).trim();
    } else if (line.startsWith("SUMMARY:") || line.startsWith("SUMMARY;")) {
      const idx = line.indexOf(":");
      if (idx !== -1) summary = unescapeIcsText(line.slice(idx + 1));
    }
  }

  return blocks;
}

/**
 * Validates a coach's external calendar .ics URL right when they save it.
 */
export async function verifyExternalIcsUrl(rawUrl: string): Promise<{
  ok: boolean;
  normalizedUrl: string;
  upcomingBusyCount?: number;
  error?: string;
}> {
  const normalizedUrl = normalizeIcsUrl(rawUrl);
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    return {
      ok: false,
      normalizedUrl,
      error:
        "Please paste a valid calendar link starting with https:// or webcal:// (ending in .ics).",
    };
  }

  try {
    const res = await fetch(normalizedUrl, {
      signal: AbortSignal.timeout(6000),
      headers: { "User-Agent": "CheerSphere/1.0" },
    });
    if (!res.ok) {
      return {
        ok: false,
        normalizedUrl,
        error: `Calendar link returned HTTP ${res.status}. Make sure you copied the Secret address in iCal format (.ics).`,
      };
    }
    const text = await res.text();
    if (!text.includes("BEGIN:VCALENDAR")) {
      return {
        ok: false,
        normalizedUrl,
        error:
          "That link is a web page, not an iCal (.ics) feed. In Google Calendar Settings → Integrate calendar, copy 'Secret address in iCal format'.",
      };
    }
    const blocks = parseIcsBusyBlocks(text);
    const todayIso = new Date().toISOString().slice(0, 10);
    const upcomingBusyCount = blocks.filter((b) => b.date >= todayIso).length;
    icsCache.set(normalizedUrl, { fetchedAt: Date.now(), blocks });
    return { ok: true, normalizedUrl, upcomingBusyCount };
  } catch {
    return {
      ok: false,
      normalizedUrl,
      error:
        "Could not reach that calendar URL. Double-check that it is the Secret iCal (.ics) link and try again.",
    };
  }
}

/**
 * Fetches and caches busy blocks from a coach's Google/Apple Calendar .ics feed URL.
 * Gracefully returns [] if URL is unset or unreachable.
 */
export async function fetchExternalBusyBlocks(
  icsUrl?: string,
  options?: { bypassCache?: boolean }
): Promise<ExternalBusyBlock[]> {
  const url = normalizeIcsUrl(icsUrl);
  if (!url || !/^https?:\/\//i.test(url)) return [];
  const cached = icsCache.get(url);
  if (
    !options?.bypassCache &&
    cached &&
    Date.now() - cached.fetchedAt < CACHE_TTL_MS
  ) {
    return cached.blocks;
  }

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4000),
      headers: { "User-Agent": "CheerSphere/1.0" },
    });
    if (!res.ok) return cached?.blocks || [];
    const text = await res.text();
    const blocks = parseIcsBusyBlocks(text);
    icsCache.set(url, { fetchedAt: Date.now(), blocks });
    return blocks;
  } catch {
    return cached?.blocks || [];
  }
}
