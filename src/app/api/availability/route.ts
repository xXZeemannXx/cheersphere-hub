import { NextRequest, NextResponse } from "next/server";
import { dbGetCoachById, dbListBookings } from "@/lib/supabaseDb";
import {
  getAvailableSlots,
  getUpcomingDatesWithAvailability,
} from "@/lib/availability";
import { fetchExternalBusyBlocks } from "@/lib/icsBusy";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const coachId = searchParams.get("coachId");
  const locationId = searchParams.get("locationId");
  const duration = Number(searchParams.get("duration") || 60);
  const date = searchParams.get("date");

  if (!coachId || !locationId) {
    return NextResponse.json(
      { error: "coachId and locationId are required" },
      { status: 400 }
    );
  }

  const coach = await dbGetCoachById(coachId);
  if (!coach) {
    return NextResponse.json({ error: "Coach not found" }, { status: 404 });
  }

  const [existingBookings, externalBusyBlocks] = await Promise.all([
    dbListBookings(),
    fetchExternalBusyBlocks(coach.externalCalendarIcsUrl),
  ]);
  const upcomingDates = getUpcomingDatesWithAvailability({
    coach,
    locationId,
    durationMinutes: duration,
    existingBookings,
    externalBusyBlocks,
    daysToScan: 21,
  });

  const selectedDate = date || upcomingDates[0]?.date || null;
  const slots = selectedDate
    ? getAvailableSlots({
        coach,
        locationId,
        date: selectedDate,
        durationMinutes: duration,
        existingBookings,
        externalBusyBlocks,
      })
    : [];

  return NextResponse.json({
    coachId: coach.id,
    locationId,
    durationMinutes: duration,
    leadTimeHours: coach.leadTimeHours,
    upcomingDates,
    selectedDate,
    slots,
  });
}
