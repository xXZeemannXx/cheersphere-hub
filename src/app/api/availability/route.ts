import { NextRequest, NextResponse } from "next/server";
import {
  dbGetCoachById,
  dbGetPopUpEvent,
  dbListBookings,
} from "@/lib/supabaseDb";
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
  const eventId = searchParams.get("eventId");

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

  const [existingBookings, externalBusyBlocks, popupEvent] = await Promise.all([
    dbListBookings(),
    fetchExternalBusyBlocks(coach.externalCalendarIcsUrl),
    eventId ? dbGetPopUpEvent(eventId) : Promise.resolve(undefined),
  ]);

  // If querying slots for a Pop-Up Clinic Event, use that coach's event hours on that exact date!
  if (popupEvent) {
    const coachSlot = popupEvent.coaches.find(
      (c) => c.coachId === coach.id && c.active
    );
    if (!coachSlot) {
      return NextResponse.json({
        coachId: coach.id,
        locationId: popupEvent.locationId,
        durationMinutes: duration,
        leadTimeHours: coach.leadTimeHours,
        upcomingDates: [],
        selectedDate: popupEvent.date,
        slots: [],
      });
    }
    const slots = getAvailableSlots({
      coach,
      locationId: popupEvent.locationId,
      date: popupEvent.date,
      durationMinutes: duration,
      existingBookings,
      externalBusyBlocks,
      overrideWindow: {
        startTime: coachSlot.startTime,
        endTime: coachSlot.endTime,
      },
    });
    const openCount = slots.filter((s) => s.available).length;
    const [y, m, d] = popupEvent.date.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return NextResponse.json({
      coachId: coach.id,
      locationId: popupEvent.locationId,
      durationMinutes: duration,
      leadTimeHours: coach.leadTimeHours,
      upcomingDates:
        openCount > 0
          ? [
              {
                date: popupEvent.date,
                dayLabel: dt.toLocaleDateString("en-US", { weekday: "short" }),
                monthDay: dt.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                }),
                openCount,
              },
            ]
          : [],
      selectedDate: popupEvent.date,
      slots,
    });
  }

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
