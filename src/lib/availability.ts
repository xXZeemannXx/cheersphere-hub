import {
  Booking,
  Coach,
  CoachScheduleRule,
  PopUpCoachSlot,
  PopUpEvent,
  PopUpTimeBlock,
} from "./types";
import { ExternalBusyBlock } from "./icsBusy";

export function getPopUpEventDates(event: Pick<PopUpEvent, "date" | "dates">): string[] {
  const list =
    Array.isArray(event.dates) && event.dates.length > 0
      ? event.dates
      : event.date
      ? [event.date]
      : [];
  return Array.from(new Set(list.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort();
}

export function getPopUpCoachWindowsForDate(
  slot: Pick<
    PopUpCoachSlot,
    "startTime" | "endTime" | "timeBlocks" | "dayWindows" | "dayBlocks"
  >,
  date: string
): PopUpTimeBlock[] {
  const perDayBlocks = slot.dayBlocks?.[date]?.filter(
    (b) => b.startTime && b.endTime && b.endTime > b.startTime
  );
  if (perDayBlocks && perDayBlocks.length > 0) {
    return perDayBlocks;
  }
  const custom = slot.dayWindows?.[date];
  if (custom?.startTime && custom?.endTime && custom.endTime > custom.startTime) {
    return [{ startTime: custom.startTime, endTime: custom.endTime }];
  }
  const multiBlocks = slot.timeBlocks?.filter(
    (b) => b.startTime && b.endTime && b.endTime > b.startTime
  );
  if (multiBlocks && multiBlocks.length > 0) {
    return multiBlocks;
  }
  return [{ startTime: slot.startTime, endTime: slot.endTime }];
}

export function getPopUpCoachWindowForDate(
  slot: Pick<
    PopUpCoachSlot,
    "startTime" | "endTime" | "timeBlocks" | "dayWindows" | "dayBlocks"
  >,
  date: string
): PopUpTimeBlock {
  return getPopUpCoachWindowsForDate(slot, date)[0];
}

export function getCoachPopUpOverrideDates(
  coachId: string,
  events: PopUpEvent[]
): string[] {
  const blocked = new Set<string>();
  for (const evt of events) {
    if (evt.overrideWeeklyAvailability === false) continue;
    const isCoachActive = evt.coaches.some(
      (c) => c.coachId === coachId && c.active
    );
    if (!isCoachActive) continue;
    for (const d of getPopUpEventDates(evt)) {
      blocked.add(d);
    }
  }
  return Array.from(blocked);
}

export const EITHER_GYM_LOCATION_ID = "__any__";

export interface AvailableSlot {
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  label: string; // e.g. "4:00 PM"
  available: boolean;
  spotsTotal?: number;
  spotsRemaining?: number;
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

export function toMinutes(time24: string): number {
  const [h, m] = time24.split(":").map(Number);
  return h * 60 + m;
}

export function ruleToTime24(hour: number, explicitTime?: string): string {
  if (explicitTime && /^\d{1,2}:\d{2}$/.test(explicitTime)) {
    const [h, m] = explicitTime.split(":").map(Number);
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
  }
  const totalMin = Math.round(hour * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

/**
 * Generates available 30-min-interval start times for a coach at a given location & date,
 * checking existing bookings to avoid double-booking.
 */
export function resolvePopUpSlotStepMinutes(
  coachSlotIntervalMinutes: number | undefined,
  eventSlotIntervalMinutes: number | undefined,
  effectiveDuration: number
): number {
  const raw =
    coachSlotIntervalMinutes !== undefined && coachSlotIntervalMinutes !== 0
      ? coachSlotIntervalMinutes
      : eventSlotIntervalMinutes;

  // Explicit fixed sub-hour intervals (30m or 45m): step by that interval (or shorter if lesson is shorter).
  if (raw === 30 || raw === 45) {
    return Math.min(raw, effectiveDuration);
  }

  // Default ("Match lesson", i.e. -1, undefined, or legacy default 60):
  // Step back-to-back by the selected lesson's exact duration so slots tile cleanly from block start
  // (e.g., 90m lessons in 12:30–3:30 or 12:30–4:30 produce ONLY 12:30 and 2:00; 60m produces 12:30, 1:30, 2:30...).
  return effectiveDuration;
}

export function getAvailableSlots(params: {
  coach: Coach;
  locationId: string;
  date: string; // YYYY-MM-DD
  durationMinutes: number;
  existingBookings: Booking[];
  externalBusyBlocks?: ExternalBusyBlock[];
  overrideWindow?: { startTime: string; endTime: string };
  overrideWindows?: PopUpTimeBlock[];
  popUpBlockedDates?: string[];
  slotCapacity?: number;
  slotStepMinutes?: number;
}): AvailableSlot[] {
  const {
    coach,
    locationId,
    date,
    durationMinutes,
    existingBookings,
    externalBusyBlocks = [],
    overrideWindow,
    overrideWindows,
    popUpBlockedDates = [],
    slotCapacity = 1,
    slotStepMinutes,
  } = params;

  const activeOverrides: PopUpTimeBlock[] =
    overrideWindows && overrideWindows.length > 0
      ? overrideWindows
      : overrideWindow
      ? [overrideWindow]
      : [];
  const hasOverride = activeOverrides.length > 0;

  // Respect coach Time Off / Blocked Dates AND Travel / Pop-Up Event date overrides
  // (unless explicitly querying slots for a Pop-Up Event via overrideWindow/overrideWindows)
  if (
    !hasOverride &&
    (coach.blockedDates?.some((b) => b.date === date) ||
      popUpBlockedDates.includes(date))
  ) {
    return [];
  }

  const [year, month, day] = date.split("-").map(Number);
  const targetDate = new Date(year, month - 1, day);
  const dayOfWeek = targetDate.getDay();

  const activeBookings = existingBookings.filter(
    (b) =>
      b.coachId === coach.id &&
      b.date === date &&
      b.status !== "cancelled"
  );

  let rules: CoachScheduleRule[] = hasOverride
    ? activeOverrides.map((w) => ({
        dayOfWeek,
        startHour: 0,
        endHour: 0,
        startTime: w.startTime,
        endTime: w.endTime,
        locationId,
      }))
    : [];

  if (!hasOverride) {
    // Check for "Either Gym Until Booked" day-lock rules:
    // If a booking already exists on this date at a DIFFERENT gym, lock the day to that booked gym!
    const lockedLocationId = activeBookings[0]?.locationId || null;

    // Find schedule rules for this coach on this day at this location (or "__any__" if coach works at this gym)
    const coachTeachesHere =
      coach.locationIds.includes(locationId) ||
      coach.schedule.some((r) => r.locationId === locationId);

    rules = coach.schedule.filter((r) => {
      if (r.dayOfWeek !== dayOfWeek) return false;
      if (r.locationId === locationId) return true;
      if (r.locationId === EITHER_GYM_LOCATION_ID && coachTeachesHere) {
        // If another gym already locked this date via first booking, block other gyms
        if (lockedLocationId && lockedLocationId !== locationId) {
          return false;
        }
        return true;
      }
      return false;
    });
  }

  if (rules.length === 0) {
    return [];
  }

  const externalBusyToday = externalBusyBlocks.filter((b) => b.date === date);

  // Compute current wall-clock time in America/New_York so lead-time cutoffs are accurate on UTC servers
  const etParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const getEt = (t: string) =>
    Number(etParts.find((p) => p.type === t)?.value || "0");
  const nowEtEpochMin = Math.floor(
    Date.UTC(
      getEt("year"),
      getEt("month") - 1,
      getEt("day"),
      getEt("hour") % 24,
      getEt("minute")
    ) / 60000
  );
  const leadCutoffEpochMin = nowEtEpochMin + coach.leadTimeHours * 60;

  const slots: AvailableSlot[] = [];
  const seenStartTimes = new Set<string>();
  const minutesToTime24 = (mins: number) =>
    `${Math.floor(mins / 60).toString().padStart(2, "0")}:${(mins % 60)
      .toString()
      .padStart(2, "0")}`;

  const useGapAnchoredTiling =
    slotCapacity === 1 &&
    Boolean(slotStepMinutes && slotStepMinutes >= 15) &&
    slotStepMinutes === durationMinutes;

  for (const rule of rules) {
    const startMin = rule.startTime
      ? toMinutes(rule.startTime)
      : Math.round(rule.startHour * 60);
    const endMin = rule.endTime
      ? toMinutes(rule.endTime)
      : Math.round(rule.endHour * 60);

    if (useGapAnchoredTiling) {
      const rawBusy: { start: number; end: number }[] = [];
      for (const b of activeBookings) {
        const start = Math.max(startMin, toMinutes(b.startTime));
        const end = Math.min(endMin, toMinutes(b.endTime));
        if (end > start) rawBusy.push({ start, end });
      }
      for (const eb of externalBusyToday) {
        const start = Math.max(startMin, eb.startMin);
        const end = Math.min(endMin, eb.endMin);
        if (end > start) rawBusy.push({ start, end });
      }
      rawBusy.sort((a, b) => a.start - b.start || a.end - b.end);

      const mergedBusy: { start: number; end: number }[] = [];
      for (const interval of rawBusy) {
        const prev = mergedBusy[mergedBusy.length - 1];
        if (prev && interval.start <= prev.end) {
          prev.end = Math.max(prev.end, interval.end);
        } else {
          mergedBusy.push({ start: interval.start, end: interval.end });
        }
      }

      const openGaps: { start: number; end: number }[] = [];
      let gapCursor = startMin;
      for (const busy of mergedBusy) {
        if (busy.start > gapCursor) {
          openGaps.push({ start: gapCursor, end: busy.start });
        }
        gapCursor = Math.max(gapCursor, busy.end);
      }
      if (gapCursor < endMin) {
        openGaps.push({ start: gapCursor, end: endMin });
      }

      const ruleSlots: AvailableSlot[] = [];
      const ruleSeenStarts = new Set<string>();

      for (const interval of rawBusy) {
        const startTime = minutesToTime24(interval.start);
        const endTime = minutesToTime24(interval.end);
        if (ruleSeenStarts.has(startTime)) continue;
        ruleSeenStarts.add(startTime);
        ruleSlots.push({
          startTime,
          endTime,
          label: formatTime12h(startTime),
          available: false,
          spotsTotal: 1,
          spotsRemaining: 0,
        });
      }

      for (const gap of openGaps) {
        for (
          let cursor = gap.start;
          cursor + durationMinutes <= gap.end;
          cursor += durationMinutes
        ) {
          const h = Math.floor(cursor / 60);
          const m = cursor % 60;
          const startTime = minutesToTime24(cursor);
          if (ruleSeenStarts.has(startTime)) continue;
          ruleSeenStarts.add(startTime);
          const endTime = addMinutes(startTime, durationMinutes);
          const slotEpochMin = Math.floor(
            Date.UTC(year, month - 1, day, h, m) / 60000
          );
          const meetsLeadTime = slotEpochMin >= leadCutoffEpochMin;
          ruleSlots.push({
            startTime,
            endTime,
            label: formatTime12h(startTime),
            available: meetsLeadTime,
            spotsTotal: 1,
            spotsRemaining: 1,
          });
        }
      }

      ruleSlots.sort((a, b) => a.startTime.localeCompare(b.startTime));
      for (const s of ruleSlots) {
        if (seenStartTimes.has(s.startTime)) continue;
        seenStartTimes.add(s.startTime);
        slots.push(s);
      }
      continue;
    }

    const stepMin =
      slotStepMinutes && slotStepMinutes >= 15
        ? slotStepMinutes
        : startMin % 30 !== 0 || durationMinutes % 30 !== 0
        ? 15
        : 30;

    for (
      let cursor = startMin;
      cursor + durationMinutes <= endMin;
      cursor += stepMin
    ) {
      const h = Math.floor(cursor / 60);
      const m = cursor % 60;
      const startTime = minutesToTime24(cursor);
      if (seenStartTimes.has(startTime)) continue;
      seenStartTimes.add(startTime);
      const endTime = addMinutes(startTime, durationMinutes);

      const slotEpochMin = Math.floor(
        Date.UTC(year, month - 1, day, h, m) / 60000
      );
      const meetsLeadTime = slotEpochMin >= leadCutoffEpochMin;

      const overlappingCount = activeBookings.filter((b) => {
        const bStart = toMinutes(b.startTime);
        const bEnd = toMinutes(b.endTime);
        return cursor < bEnd && cursor + durationMinutes > bStart;
      }).length;

      const spotsTotal = Math.max(1, slotCapacity);
      const spotsRemaining = Math.max(0, spotsTotal - overlappingCount);

      const overlapsExternal = externalBusyToday.some(
        (b) => cursor < b.endMin && cursor + durationMinutes > b.startMin
      );

      slots.push({
        startTime,
        endTime,
        label: formatTime12h(startTime),
        available: meetsLeadTime && spotsRemaining > 0 && !overlapsExternal,
        spotsTotal,
        spotsRemaining,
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
  externalBusyBlocks?: ExternalBusyBlock[];
  popUpBlockedDates?: string[];
  daysToScan?: number;
}): { date: string; dayLabel: string; monthDay: string; openCount: number }[] {
  const {
    coach,
    locationId,
    durationMinutes,
    existingBookings,
    externalBusyBlocks = [],
    popUpBlockedDates = [],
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
      externalBusyBlocks,
      popUpBlockedDates,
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
