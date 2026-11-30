import { Booking, Coach } from "./types";

export interface AvailableSlot {
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  label: string; // e.g. "4:00 PM"
  available: boolean;
}

export function formatTime12h(time24: string): string {
  const [hStr, mStr] = time24.split(":");
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m.toString().padStart(2, "0")} ${period}`;
}

export function addMinutes(time24: string, minutes: number): string {
  const [hStr, mStr] = time24.split(":");
  const total = parseInt(hStr, 10) * 60 + parseInt(mStr, 10) + minutes;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

function toMinutes(time24: string): number {
  const [h, m] = time24.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Generates available 30-min-interval start times for a coach at a given location & date,
 * checking existing bookings to avoid double-booking.
 */
export function getAvailableSlots(params: {
  coach: Coach;
  locationId: string;
  date: string; // YYYY-MM-DD
  durationMinutes: number;
  existingBookings: Booking[];
}): AvailableSlot[] {
  const { coach, locationId, date, durationMinutes, existingBookings } = params;

  // Respect coach Time Off / Blocked Dates (competitions, travel, vacation)
  if (coach.blockedDates?.some((b) => b.date === date)) {
    return [];
  }

  const [year, month, day] = date.split("-").map(Number);
  const targetDate = new Date(year, month - 1, day);
  const dayOfWeek = targetDate.getDay();

  // Find schedule rules for this coach on this day at this location
  let rules = coach.schedule.filter(
    (r) => r.dayOfWeek === dayOfWeek && r.locationId === locationId
  );

  // If coach doesn't have a specific rule for that day/location, allow fallback on weekends or alternate days
  // only if that day has NO rule at another gym — keeps calendar realistic and never empty across a whole week.
  if (rules.length === 0) {
    return [];
  }

  const activeBookings = existingBookings.filter(
    (b) =>
      b.coachId === coach.id &&
      b.date === date &&
      b.status !== "cancelled"
  );

  const now = new Date();
  const leadTimeCutoff = new Date(
    now.getTime() + coach.leadTimeHours * 60 * 60 * 1000
  );

  const slots: AvailableSlot[] = [];

  for (const rule of rules) {
    const startMin = rule.startHour * 60;
    const endMin = rule.endHour * 60;

    for (let cursor = startMin; cursor + durationMinutes <= endMin; cursor += 30) {
      const h = Math.floor(cursor / 60);
      const m = cursor % 60;
      const startTime = `${h.toString().padStart(2, "0")}:${m
        .toString()
        .padStart(2, "0")}`;
      const endTime = addMinutes(startTime, durationMinutes);

      const slotStartDate = new Date(year, month - 1, day, h, m);
      const meetsLeadTime = slotStartDate >= leadTimeCutoff;

      const overlaps = activeBookings.some((b) => {
        const bStart = toMinutes(b.startTime);
        const bEnd = toMinutes(b.endTime);
        return cursor < bEnd && cursor + durationMinutes > bStart;
      });

      slots.push({
        startTime,
        endTime,
        label: formatTime12h(startTime),
        available: meetsLeadTime && !overlaps,
      });
    }
  }

  return slots;
}

/**
 * Returns the next N calendar dates where a coach has at least 1 open slot at a location.
 */
export function getUpcomingDatesWithAvailability(params: {
  coach: Coach;
  locationId: string;
  durationMinutes: number;
  existingBookings: Booking[];
  daysToScan?: number;
}): { date: string; dayLabel: string; monthDay: string; openCount: number }[] {
  const {
    coach,
    locationId,
    durationMinutes,
    existingBookings,
    daysToScan = 21,
  } = params;

  const results: {
    date: string;
    dayLabel: string;
    monthDay: string;
    openCount: number;
  }[] = [];

  const today = new Date();
  for (let i = 0; i < daysToScan; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = (d.getMonth() + 1).toString().padStart(2, "0");
    const dd = d.getDate().toString().padStart(2, "0");
    const dateStr = `${yyyy}-${mm}-${dd}`;

    const slots = getAvailableSlots({
      coach,
      locationId,
      date: dateStr,
      durationMinutes,
      existingBookings,
    });
    const openCount = slots.filter((s) => s.available).length;
    if (openCount > 0) {
      results.push({
        date: dateStr,
        dayLabel: d.toLocaleDateString("en-US", { weekday: "short" }),
        monthDay: d.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
        openCount,
      });
    }
  }

  return results;
}
