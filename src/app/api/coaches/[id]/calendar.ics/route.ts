import { NextResponse } from "next/server";
import { getLiveCoachById } from "@/lib/coachStore";
import { listBookings } from "@/lib/store";
import { formatPrice } from "@/lib/data";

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
  const coach = getLiveCoachById(id);
  if (!coach) {
    return NextResponse.json({ error: "Coach not found" }, { status: 404 });
  }

  const confirmedBookings = listBookings().filter(
    (b) => b.coachId === coach.id && b.status === "confirmed"
  );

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
  ];

  for (const b of confirmedBookings) {
    const dateCompact = b.date.replace(/-/g, "");
    const startCompact = b.startTime.replace(":", "") + "00";
    const endCompact = b.endTime.replace(":", "") + "00";
    const payLabel = b.paidDirectly
      ? "Paid Directly"
      : `Due at Lesson (${formatPrice(b.priceCents)})`;

    const descParts = [
      `Confirmation: ${b.confirmationCode}`,
      `Athlete: ${b.athleteName} (Age ${b.athleteAge} · ${b.athleteLevel})`,
      `Contact: ${b.contactEmail} · ${b.contactPhone}`,
      `Payment: ${payLabel}`,
      b.notes ? `Goal: ${b.notes}` : "",
      b.priorUnpaidFlags && b.priorUnpaidFlags > 0
        ? `HEADS-UP: ${b.priorUnpaidFlags} prior unpaid/no-show flag(s) on file.`
        : "",
    ].filter(Boolean);

    lines.push(
      "BEGIN:VEVENT",
      `UID:${b.id}@cheersphere.net`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART;TZID=America/New_York:${dateCompact}T${startCompact}`,
      `DTEND;TZID=America/New_York:${dateCompact}T${endCompact}`,
      `SUMMARY:${escapeIcsText(`${b.serviceTitle} — ${b.athleteName}`)}`,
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
