import { NextResponse } from "next/server";
import { dbListBookings, dbListCoaches } from "@/lib/supabaseDb";
import { formatPrice } from "@/lib/data";
import { isProCoach } from "@/lib/coachTier";

export const dynamic = "force-dynamic";

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const allCoaches = await dbListCoaches();
  const coach = allCoaches.find((c) => c.id === id || c.slug === id);
  if (!coach) {
    return NextResponse.json({ error: "Coach not found" }, { status: 404 });
  }
  if (!isProCoach(coach)) {
    return NextResponse.json(
      { error: "Calendar .ics feed sync requires CheerSphere Pro." },
      { status: 403 }
    );
  }

  const allBookings = await dbListBookings();
  const confirmedBookings = allBookings
    .filter((b) => b.coachId === coach.id && b.status === "confirmed")
    .sort((a, b) => {
      const d = a.date.localeCompare(b.date);
      return d !== 0 ? d : a.startTime.localeCompare(b.startTime);
    });

  const nowStamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CheerSphere//Coach Calendar Feed//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(`CheerSphere · ${coach.name}`)}`,
    "X-WR-TIMEZONE:America/New_York",
    "REFRESH-INTERVAL;VALUE=DURATION:PT15M",
    "X-PUBLISHED-TTL:PT15M",
    "BEGIN:VTIMEZONE",
    "TZID:America/New_York",
    "BEGIN:DAYLIGHT",
    "TZOFFSETFROM:-0500",
    "TZOFFSETTO:-0400",
    "TZNAME:EDT",
    "DTSTART:19700308T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
    "END:DAYLIGHT",
    "BEGIN:STANDARD",
    "TZOFFSETFROM:-0400",
    "TZOFFSETTO:-0500",
    "TZNAME:EST",
    "DTSTART:19701101T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  for (const b of confirmedBookings) {
    const dateCompact = b.date.replace(/-/g, "");
    const startCompact = b.startTime.replace(":", "") + "00";
    const endCompact = b.endTime.replace(":", "") + "00";
    const payLabel = b.paidDirectly
      ? "Paid Directly"
      : `Due at Lesson (${formatPrice(b.priceCents)})`;

    const firstNameOnly = b.athleteName.trim().split(/\s+/)[0] || "Athlete";
    const descParts = [
      `Confirmation: ${b.confirmationCode}`,
      `Athlete: ${firstNameOnly} (${b.athleteLevel})`,
      `Payment: ${payLabel}`,
      "View full family contact details inside Coach Hub -> Bookings.",
    ].filter(Boolean);

    lines.push(
      "BEGIN:VEVENT",
      `UID:${b.id}@cheersphere.net`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;TZID=America/New_York:${dateCompact}T${startCompact}`,
      `DTEND;TZID=America/New_York:${dateCompact}T${endCompact}`,
      `SUMMARY:${escapeIcsText(`${b.serviceTitle} — ${firstNameOnly}`)}`,
      `LOCATION:${escapeIcsText(`${b.locationName}, ${b.locationAddress}`)}`,
      `DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`,
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");

  return new NextResponse(lines.join("\r\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="cheersphere-${coach.slug}.ics"`,
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
