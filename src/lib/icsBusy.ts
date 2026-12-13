export interface ExternalBusyBlock {
  date: string; // YYYY-MM-DD
  startMin: number; // minutes since midnight (0..1440)
  endMin: number; // minutes since midnight (0..1440)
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

export function parseIcsBusyBlocks(icsText: string): ExternalBusyBlock[] {
  // Unfold RFC 5545 folded lines
  const unfolded = icsText.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);

  const blocks: ExternalBusyBlock[] = [];
  let inEvent = false;
  let dtStartRaw = "";
  let dtEndRaw = "";
  let status = "";
  let rruleRaw = "";

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      inEvent = true;
      dtStartRaw = "";
      dtEndRaw = "";
      status = "";
      rruleRaw = "";
      continue;
    }
    if (line === "END:VEVENT") {
      inEvent = false;
      if (status.toUpperCase() === "CANCELLED" || !dtStartRaw) continue;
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
          blocks.push({ date: iso, startMin: 0, endMin: 24 * 60 });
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
        });

        // Bounded weekly recurrence expansion (RRULE:FREQ=WEEKLY) for the next 60 days
        if (rruleRaw && /FREQ=WEEKLY/i.test(rruleRaw)) {
          const intervalM = rruleRaw.match(/INTERVAL=(\d+)/i);
          const countM = rruleRaw.match(/COUNT=(\d+)/i);
          const untilM = rruleRaw.match(/UNTIL=(\d{8})/i);
          const intervalWeeks = Math.max(1, Number(intervalM?.[1] || 1));
          const maxOccurrences = Math.min(12, countM ? Number(countM[1]) : 10);
          const untilIso = untilM
            ? `${untilM[1].slice(0, 4)}-${untilM[1].slice(4, 6)}-${untilM[1].slice(6, 8)}`
            : null;
          const [sy, sm, sd] = start.date.split("-").map(Number);
          const cur = new Date(Date.UTC(sy, sm - 1, sd));
          for (let occ = 1; occ < maxOccurrences; occ++) {
            cur.setUTCDate(cur.getUTCDate() + intervalWeeks * 7);
            const iso = `${cur.getUTCFullYear()}-${String(
              cur.getUTCMonth() + 1
            ).padStart(2, "0")}-${String(cur.getUTCDate()).padStart(2, "0")}`;
            if (untilIso && iso > untilIso) break;
            blocks.push({ date: iso, startMin: start.minutes, endMin });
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
    } else if (line.startsWith("RRULE:")) {
      rruleRaw = line.slice(6).trim();
    }
  }

  return blocks;
}

/**
 * Fetches and caches busy blocks from a coach's Google/Apple Calendar .ics feed URL.
 * Gracefully returns [] if URL is unset or unreachable.
 */
export async function fetchExternalBusyBlocks(
  icsUrl?: string
): Promise<ExternalBusyBlock[]> {
  if (!icsUrl || !/^https?:\/\//i.test(icsUrl.trim())) return [];
  const url = icsUrl.trim();
  const cached = icsCache.get(url);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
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
