import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import {
  dbListBookings,
  dbListCoaches,
  dbListLocations,
  dbUpdateBooking,
} from "@/lib/supabaseDb";
import { isProCoach } from "@/lib/coachTier";
import { sendLessonReminderEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

async function authorizeCron(request: NextRequest): Promise<boolean> {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization") || "";
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true;
  }
  const auth = await verifyRequestUser(request);
  return auth.ok && auth.isAdmin;
}

/**
 * Converts YYYY-MM-DD + HH:mm in America/New_York to a UTC epoch timestamp (ms).
 */
function parseEasternToUtcMs(dateIso: string, timeHhMm: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso) || !/^\d{2}:\d{2}$/.test(timeHhMm)) {
    return null;
  }
  const [y, m, d] = dateIso.split("-").map(Number);
  const [hh, mm] = timeHhMm.split(":").map(Number);
  // Compute UTC offset for America/New_York on that calendar date
  const guessUtc = Date.UTC(y, m - 1, d, hh, mm, 0);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(guessUtc));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
  const nyAsUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    0
  );
  const offsetMs = nyAsUtc - guessUtc;
  return guessUtc - offsetMs;
}

async function runReminders(dryRun: boolean) {
  const [bookings, coaches, locations] = await Promise.all([
    dbListBookings(),
    dbListCoaches(),
    dbListLocations(),
  ]);

  const coachMap = new Map(coaches.map((c) => [c.id, c]));
  const locationMap = new Map(locations.map((l) => [l.id, l]));

  const nowMs = Date.now();
  const minAheadMs = 1 * 60 * 60 * 1000; // 1 hour
  const maxAheadMs = 36 * 60 * 60 * 1000; // 36 hours (covers 24h window cleanly on daily cron)

  let checked = 0;
  let sent = 0;
  let previewed = 0;
  let skippedAlreadySent = 0;
  let skippedNonPro = 0;

  const matchedIds: string[] = [];

  for (const booking of bookings) {
    if (booking.status !== "confirmed") continue;
    const startMs = parseEasternToUtcMs(booking.date, booking.startTime);
    if (startMs === null) continue;
    const deltaMs = startMs - nowMs;
    if (deltaMs < minAheadMs || deltaMs > maxAheadMs) continue;

    checked += 1;

    if (booking.reminder24hSentAt) {
      skippedAlreadySent += 1;
      continue;
    }

    const coach = coachMap.get(booking.coachId);
    if (!coach || !isProCoach(coach)) {
      skippedNonPro += 1;
      continue;
    }

    matchedIds.push(booking.id);
    if (dryRun) {
      previewed += 1;
      continue;
    }

    const loc = locationMap.get(booking.locationId);
    const result = await sendLessonReminderEmail(booking, coach, loc);

    if (result.deliveredVia === "resend_live") {
      sent += 1;
      await dbUpdateBooking(booking.id, {
        reminder24hSentAt: new Date().toISOString(),
      });
    } else if (result.deliveredVia === "preview_mode") {
      previewed += 1;
      await dbUpdateBooking(booking.id, {
        reminder24hSentAt: new Date().toISOString(),
      });
    } else {
      skippedNonPro += 1;
    }
  }

  return {
    ok: true,
    dryRun,
    checked,
    sent,
    previewed,
    skippedAlreadySent,
    skippedNonPro,
    matchedIds,
  };
}

export async function GET(request: NextRequest) {
  try {
    const allowed = await authorizeCron(request);
    if (!allowed) {
      return NextResponse.json(
        { error: "Unauthorized: CRON_SECRET or Admin session required." },
        { status: 401 }
      );
    }
    const dryRun = new URL(request.url).searchParams.get("dryRun") === "true";
    const summary = await runReminders(dryRun);
    return NextResponse.json(summary);
  } catch (err) {
    console.error("24h reminder cron error:", err);
    return NextResponse.json(
      { error: "Unable to process 24-hour reminders." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
