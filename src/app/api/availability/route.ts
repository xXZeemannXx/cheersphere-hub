import { NextRequest, NextResponse } from "next/server";
import {
  dbGetCoachById,
  dbGetPopUpEvent,
  dbListBookings,
  dbListPopUpEvents,
} from "@/lib/supabaseDb";
import {
  getAvailableSlots,
  getCoachPopUpOverrideDates,
  getPopUpCoachWindowForDate,
  getPopUpEventDates,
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

  const [existingBookings, externalBusyBlocks, popupEvent, allPopUpEvents] =
    await Promise.all([
      dbListBookings(),
      fetchExternalBusyBlocks(coach.externalCalendarIcsUrl),
      eventId ? dbGetPopUpEvent(eventId) : Promise.resolve(undefined),
      eventId ? Promise.resolve([]) : dbListPopUpEvents(),
    ]);

  // If querying slots for a Pop-Up Clinic / Travel Event, use that coach's event hours on its date(s)!
  if (popupEvent) {
    const coachSlot = popupEvent.coaches.find(
      (c) => c.coachId === coach.id && c.active
    );
    const eventDates = getPopUpEventDates(popupEvent);
    const targetDate =
      date && eventDates.includes(date) ? date : eventDates[0] || popupEvent.date;

    if (!coachSlot || eventDates.length === 0) {
      return NextResponse.json({
        coachId: coach.id,
        locationId: popupEvent.locationId,
        durationMinutes: duration,
        leadTimeHours: coach.leadTimeHours,
        upcomingDates: [],
        selectedDate: targetDate,
        slots: [],
      });
    }

    const upcomingDates = eventDates
      .map((dStr) => {
        const win = getPopUpCoachWindowForDate(coachSlot, dStr);
        const daySlots = getAvailableSlots({
          coach,
          locationId: popupEvent.locationId,
          date: dStr,
          durationMinutes: duration,
          existingBookings,
          externalBusyBlocks,
          overrideWindow: win,
        });
        const openCount = daySlots.filter((s) => s.available).length;
        const [y, m, d] = dStr.split("-").map(Number);
        const dt = new Date(y, m - 1, d);
        return {
          date: dStr,
          dayLabel: dt.toLocaleDateString("en-US", { weekday: "short" }),
          monthDay: dt.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          }),
          openCount,
        };
      })
      .filter((d) => d.openCount > 0);

    const activeDate =
      date && eventDates.includes(date)
        ? date
        : upcomingDates[0]?.date || targetDate;

    const slots = getAvailableSlots({
      coach,
      locationId: popupEvent.locationId,
      date: activeDate,
      durationMinutes: duration,
      existingBookings,
      externalBusyBlocks,
      overrideWindow: getPopUpCoachWindowForDate(coachSlot, activeDate),
    });

    return NextResponse.json({
      coachId: coach.id,
      locationId: popupEvent.locationId,
      durationMinutes: duration,
      leadTimeHours: coach.leadTimeHours,
      upcomingDates,
      selectedDate: activeDate,
      slots,
    });
  }

  // Regular weekly availability: automatically block dates where this coach has a Travel/Pop-Up override
  const popUpBlockedDates = getCoachPopUpOverrideDates(coach.id, allPopUpEvents);

  const upcomingDates = getUpcomingDatesWithAvailability({
    coach,
    locationId,
    durationMinutes: duration,
    existingBookings,
    externalBusyBlocks,
    popUpBlockedDates,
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
        popUpBlockedDates,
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
