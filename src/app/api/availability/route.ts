import { NextRequest, NextResponse } from "next/server";
import { getLiveCoachById } from "@/lib/coachStore";
import {
  getAvailableSlots,
  getUpcomingDatesWithAvailability,
} from "@/lib/availability";
import { listBookings } from "@/lib/store";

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

  const coach = getLiveCoachById(coachId);
  if (!coach) {
    return NextResponse.json({ error: "Coach not found" }, { status: 404 });
  }

  const existingBookings = listBookings();
  const upcomingDates = getUpcomingDatesWithAvailability({
    coach,
    locationId,
    durationMinutes: duration,
    existingBookings,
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
