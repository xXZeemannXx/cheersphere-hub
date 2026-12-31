import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import {
  dbListBookings,
  dbListCoaches,
  dbListLocations,
  dbUpdateBooking,
  dbUpdateCoach,
} from "@/lib/supabaseDb";
import { isProCoach } from "@/lib/coachTier";
import {
  sendCoachDailyScheduleEmail,
  sendLessonReminderEmail,
} from "@/lib/email";
import {
  sendCoachDailyDigestPush,
  sendLessonReminderPush,
} from "@/lib/push";
import { Booking } from "@/lib/types";

export const dynamic = "force-dynamic";

type ReminderWindow = "morning" | "evening" | "auto";

async function authorizeCron(request: NextRequest): Promise<boolean> {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization") || "";
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true;
  }
  const auth = await verifyRequestUser(request);
  return auth.ok && auth.isAdmin;
}

function getEasternDateParts(date: Date): {
  todayET: string;
  tomorrowET: string;
  hourET: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
  const todayET = `${get("year")}-${get("month")}-${get("day")}`;
  const hourET = Number(get("hour")) % 24;

  // Add 24h from midday UTC of todayET to avoid DST boundary drift
  const [y, m, d] = todayET.split("-").map(Number);
  const tomorrowDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0) + 86_400_000);
  const tomorrowParts = formatter.formatToParts(tomorrowDate);
  const getT = (t: string) =>
    tomorrowParts.find((p) => p.type === t)?.value || "00";
  const tomorrowET = `${getT("year")}-${getT("month")}-${getT("day")}`;

  return { todayET, tomorrowET, hourET };
}

async function runReminders(dryRun: boolean, windowParam: ReminderWindow) {
  const [bookings, coaches, locations] = await Promise.all([
    dbListBookings(),
    dbListCoaches(),
    dbListLocations(),
  ]);

  const coachMap = new Map(coaches.map((c) => [c.id, c]));
  const locationMap = new Map(locations.map((l) => [l.id, l]));

  const { todayET, tomorrowET, hourET } = getEasternDateParts(new Date());
  const effectiveWindow: "morning" | "evening" =
    windowParam === "auto"
      ? hourET < 15
        ? "morning"
        : "evening"
      : windowParam;

  let checked = 0;
  let sent = 0;
  let sentPushReminders = 0;
  let previewed = 0;
  let skippedAlreadySent = 0;
  let skippedNonPro = 0;
  const matchedIds: string[] = [];

  let sentDigests = 0;
  let sentPushDigests = 0;
  let previewedDigests = 0;
  let skippedAlreadySentDigests = 0;
  let skippedNonProDigests = 0;
  const digestCoachIds: string[] = [];

  if (effectiveWindow === "morning") {
    // 1. Coach Morning Schedule Digests (for confirmed lessons today)
    const todayByCoach = new Map<string, Booking[]>();
    for (const booking of bookings) {
      if (booking.status !== "confirmed" || booking.date !== todayET) continue;
      const list = todayByCoach.get(booking.coachId) || [];
      list.push(booking);
      todayByCoach.set(booking.coachId, list);
    }

    for (const [coachId, coachBookings] of todayByCoach.entries()) {
      const coach = coachMap.get(coachId);
      if (!coach) continue;
      if (coach.lastDailyDigestDate === todayET) {
        skippedAlreadySentDigests += 1;
        continue;
      }
      digestCoachIds.push(coach.id);
      if (dryRun) {
        previewedDigests += 1;
        continue;
      }

      let emailSent = false;
      if (isProCoach(coach)) {
        const res = await sendCoachDailyScheduleEmail(
          coach,
          todayET,
          coachBookings
        );
        if (res.deliveredVia === "resend_live") {
          sentDigests += 1;
          emailSent = true;
        } else if (res.deliveredVia === "preview_mode") {
          previewedDigests += 1;
        } else {
          skippedNonProDigests += 1;
        }
      } else {
        skippedNonProDigests += 1;
      }

      const pushRes = await sendCoachDailyDigestPush(
        coach,
        todayET,
        coachBookings
      );
      if (pushRes.sent > 0) {
        sentPushDigests += pushRes.sent;
      }

      if (emailSent || pushRes.sent > 0) {
        await dbUpdateCoach(coach.id, { lastDailyDigestDate: todayET });
      }
    }

    // 2. Same-Day Athlete Reminders for Afternoon / Evening lessons (>= 12:00 ET)
    for (const booking of bookings) {
      if (booking.status !== "confirmed") continue;
      if (booking.date !== todayET || booking.startTime < "12:00") continue;

      checked += 1;
      if (booking.reminder24hSentAt) {
        skippedAlreadySent += 1;
        continue;
      }
      const coach = coachMap.get(booking.coachId);
      if (!coach) continue;

      matchedIds.push(booking.id);
      if (dryRun) {
        previewed += 1;
        continue;
      }

      let emailSent = false;
      if (isProCoach(coach)) {
        const loc = locationMap.get(booking.locationId);
        const result = await sendLessonReminderEmail(booking, coach, loc, {
          timing: "same_day_afternoon",
        });
        if (result.deliveredVia === "resend_live") {
          sent += 1;
          emailSent = true;
        } else if (result.deliveredVia === "preview_mode") {
          previewed += 1;
        } else {
          skippedNonPro += 1;
        }
      } else {
        skippedNonPro += 1;
      }

      const pushRes = await sendLessonReminderPush(
        booking,
        coach,
        "same_day_afternoon"
      );
      if (pushRes.sent > 0) {
        sentPushReminders += pushRes.sent;
      }

      if (emailSent || pushRes.sent > 0) {
        await dbUpdateBooking(booking.id, {
          reminder24hSentAt: new Date().toISOString(),
        });
      }
    }
  } else {
    // Evening Window: Night-before Athlete Reminders for Morning lessons (< 12:00 ET) tomorrow
    for (const booking of bookings) {
      if (booking.status !== "confirmed") continue;
      if (booking.date !== tomorrowET || booking.startTime >= "12:00") continue;

      checked += 1;
      if (booking.reminder24hSentAt) {
        skippedAlreadySent += 1;
        continue;
      }
      const coach = coachMap.get(booking.coachId);
      if (!coach) continue;

      matchedIds.push(booking.id);
      if (dryRun) {
        previewed += 1;
        continue;
      }

      let emailSent = false;
      if (isProCoach(coach)) {
        const loc = locationMap.get(booking.locationId);
        const result = await sendLessonReminderEmail(booking, coach, loc, {
          timing: "night_before_morning",
        });
        if (result.deliveredVia === "resend_live") {
          sent += 1;
          emailSent = true;
        } else if (result.deliveredVia === "preview_mode") {
          previewed += 1;
        } else {
          skippedNonPro += 1;
        }
      } else {
        skippedNonPro += 1;
      }

      const pushRes = await sendLessonReminderPush(
        booking,
        coach,
        "night_before_morning"
      );
      if (pushRes.sent > 0) {
        sentPushReminders += pushRes.sent;
      }

      if (emailSent || pushRes.sent > 0) {
        await dbUpdateBooking(booking.id, {
          reminder24hSentAt: new Date().toISOString(),
        });
      }
    }
  }

  return {
    ok: true,
    dryRun,
    effectiveWindow,
    todayET,
    tomorrowET,
    hourET,
    checked,
    sent,
    sentPushReminders,
    previewed,
    skippedAlreadySent,
    skippedNonPro,
    matchedIds,
    digests: {
      sent: sentDigests,
      sentPushDigests,
      previewed: previewedDigests,
      skippedAlreadySent: skippedAlreadySentDigests,
      skippedNonPro: skippedNonProDigests,
      coachIds: digestCoachIds,
    },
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
    const { searchParams } = new URL(request.url);
    const dryRun = searchParams.get("dryRun") === "true";
    const rawWindow = searchParams.get("window");
    const windowParam: ReminderWindow =
      rawWindow === "morning" || rawWindow === "evening" ? rawWindow : "auto";

    const summary = await runReminders(dryRun, windowParam);
    return NextResponse.json(summary);
  } catch (err) {
    console.error("Smart reminder cron error:", err);
    return NextResponse.json(
      { error: "Unable to process scheduled reminders." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
