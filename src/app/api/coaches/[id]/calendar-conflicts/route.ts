import { NextRequest, NextResponse } from "next/server";
import { dbGetCoachById } from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";
import { fetchExternalBusyBlocks } from "@/lib/icsBusy";
import { toMinutes } from "@/lib/availability";

function getEtTodayIso(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyRequestUser(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const coach = await dbGetCoachById(id);
  if (!coach) {
    return NextResponse.json({ error: "Coach not found" }, { status: 404 });
  }

  const canView =
    auth.isAdmin ||
    auth.linkedCoachId === coach.id ||
    (coach.email &&
      coach.email.trim().toLowerCase() === auth.email.toLowerCase());
  if (!canView) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!coach.externalCalendarIcsUrl) {
    return NextResponse.json({
      connected: false,
      weeklyConflicts: [],
      busyBlocks: [],
    });
  }

  const refresh = request.nextUrl.searchParams.get("refresh") === "1";
  const allBlocks = await fetchExternalBusyBlocks(
    coach.externalCalendarIcsUrl,
    { bypassCache: refresh }
  );

  const todayIso = getEtTodayIso();
  const cutoff30Iso = addDaysIso(todayIso, 30);

  const busyBlocks = allBlocks
    .filter((b) => b.date >= todayIso)
    .sort(
      (a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin
    );

  const seenWeekly = new Set<string>();
  const weeklyConflicts: Array<{
    date: string;
    startMin: number;
    endMin: number;
    allDay: boolean;
    summary: string;
  }> = [];

  for (const b of busyBlocks) {
    if (b.date > cutoff30Iso) continue;
    const [y, m, d] = b.date.split("-").map(Number);
    const dow = new Date(y, m - 1, d).getDay();
    const overlapsWeekly = (coach.schedule || []).some((rule) => {
      if (rule.dayOfWeek !== dow) return false;
      const rStart = rule.startTime
        ? toMinutes(rule.startTime)
        : Math.round(rule.startHour * 60);
      const rEnd = rule.endTime
        ? toMinutes(rule.endTime)
        : Math.round(rule.endHour * 60);
      return b.startMin < rEnd && b.endMin > rStart;
    });
    if (!overlapsWeekly) continue;

    const summary = b.summary || "Busy event";
    const key = `${b.date}|${b.startMin}|${b.endMin}|${summary}`;
    if (seenWeekly.has(key)) continue;
    seenWeekly.add(key);
    weeklyConflicts.push({
      date: b.date,
      startMin: b.startMin,
      endMin: b.endMin,
      allDay: Boolean(b.allDay),
      summary,
    });
  }

  return NextResponse.json({
    connected: true,
    weeklyConflicts,
    busyBlocks,
  });
}
