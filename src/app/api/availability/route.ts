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
  getPopUpCoachWindowsForDate,
  getPopUpEventDates,
  getUpcomingDatesWithAvailability,
  resolvePopUpSlotStepMinutes,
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
    const format = popupEvent.format || "private_slots";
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

    // General Admission Clinic: one shared session per day with total capacity counter
    if (format === "general_admission") {
      const totalCapacity = Math.max(1, popupEvent.maxAthletesPerSlot || 30);
      const gaServiceId = `popup_${popupEvent.id}`;
      const upcomingDates = eventDates.map((dStr) => {
        const booked = existingBookings.filter(
          (b) =>
            b.status !== "cancelled" &&
            b.date === dStr &&
            b.serviceId === gaServiceId
        ).length;
        const remaining = Math.max(0, totalCapacity - booked);
        const [y, m, d] = dStr.split("-").map(Number);
        const dt = new Date(y, m - 1, d);
        return {
          date: dStr,
          dayLabel: dt.toLocaleDateString("en-US", { weekday: "short" }),
          monthDay: dt.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          }),
          openCount: remaining,
        };
      });

      const activeDate =
        date && eventDates.includes(date)
          ? date
          : upcomingDates.find((d) => d.openCount > 0)?.date || targetDate;
      const win = getPopUpCoachWindowForDate(coachSlot, activeDate);
      const bookedActive = existingBookings.filter(
        (b) =>
          b.status !== "cancelled" &&
          b.date === activeDate &&
          b.serviceId === gaServiceId
      ).length;
      const remainingActive = Math.max(0, totalCapacity - bookedActive);

      return NextResponse.json({
        coachId: coach.id,
        locationId: popupEvent.locationId,
        durationMinutes: duration,
        leadTimeHours: coach.leadTimeHours,
        upcomingDates: upcomingDates.filter((d) => d.openCount > 0),
        selectedDate: activeDate,
        slots: [
          {
            startTime: win.startTime,
            endTime: win.endTime,
            label: `${win.startTime} – ${win.endTime}`,
            available: remainingActive > 0,
            spotsTotal: totalCapacity,
            spotsRemaining: remainingActive,
          },
        ],
      });
    }

    const effectiveDuration =
      format === "small_group_slots"
        ? popupEvent.slotDurationMinutes || duration
        : duration;
    const slotCapacity =
      format === "small_group_slots"
        ? Math.max(1, popupEvent.maxAthletesPerSlot || 4)
        : 1;
    const slotStepMinutes = resolvePopUpSlotStepMinutes(
      coachSlot.slotIntervalMinutes,
      popupEvent.slotIntervalMinutes,
      effectiveDuration
    );
    const popupExternalBusy = popupEvent.respectExternalCalendar
      ? externalBusyBlocks
      : [];

    const upcomingDates = eventDates
      .map((dStr) => {
        const wins = getPopUpCoachWindowsForDate(coachSlot, dStr);
        const daySlots = getAvailableSlots({
          coach,
          locationId: popupEvent.locationId,
          date: dStr,
          durationMinutes: effectiveDuration,
          existingBookings,
          externalBusyBlocks: popupExternalBusy,
          overrideWindows: wins,
          slotCapacity,
          slotStepMinutes,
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
      durationMinutes: effectiveDuration,
      existingBookings,
      externalBusyBlocks: popupExternalBusy,
      overrideWindows: getPopUpCoachWindowsForDate(coachSlot, activeDate),
      slotCapacity,
      slotStepMinutes,
    });

    return NextResponse.json({
      coachId: coach.id,
      locationId: popupEvent.locationId,
      durationMinutes: effectiveDuration,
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
