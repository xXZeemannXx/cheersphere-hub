import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, "..");

function loadTsModule<T>(relPath: string): T {
  const fullPath = path.join(ROOT, relPath);
  const source = fs.readFileSync(fullPath, "utf-8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });
  const mod: { exports: Record<string, unknown> } = { exports: {} };
  const fn = new Function("exports", "require", "module", transpiled.outputText);
  fn(mod.exports, require, mod);
  return mod.exports as T;
}

interface SlotResult {
  startTime: string;
  endTime: string;
  label: string;
  available: boolean;
  spotsTotal?: number;
  spotsRemaining?: number;
}

const availability = loadTsModule<{
  resolvePopUpSlotStepMinutes: (
    coachSlotIntervalMinutes: number | undefined,
    eventSlotIntervalMinutes: number | undefined,
    effectiveDuration: number
  ) => number;
  getAvailableSlots: (params: {
    coach: {
      id: string;
      leadTimeHours: number;
      locationIds: string[];
      schedule: Array<{
        dayOfWeek: number;
        startHour: number;
        endHour: number;
        startTime?: string;
        endTime?: string;
        locationId: string;
      }>;
      blockedDates?: Array<{ date: string; reason: string }>;
    };
    locationId: string;
    date: string;
    durationMinutes: number;
    existingBookings: Array<{
      coachId: string;
      date: string;
      startTime: string;
      endTime: string;
      status: string;
      locationId: string;
    }>;
    overrideWindows?: Array<{ startTime: string; endTime: string }>;
    slotCapacity?: number;
    slotStepMinutes?: number;
  }) => SlotResult[];
}>("src/lib/availability.ts");

const TEST_COACH = {
  id: "zach-lemunyon",
  leadTimeHours: 0,
  locationIds: ["loc-1"],
  schedule: [],
  blockedDates: [],
};

const TEST_DATE = "2027-01-30";
const CLINIC_WINDOWS = [
  { startTime: "12:30", endTime: "16:30" },
  { startTime: "18:00", endTime: "20:00" },
];

test("Match lesson re-anchors after mixed 60m + 90m bookings to open 3:00-4:30 and 3:00-4:00", () => {
  const existingBookings = [
    {
      coachId: "zach-lemunyon",
      date: TEST_DATE,
      startTime: "12:30",
      endTime: "13:30",
      status: "confirmed",
      locationId: "loc-1",
    },
    {
      coachId: "zach-lemunyon",
      date: TEST_DATE,
      startTime: "13:30",
      endTime: "15:00",
      status: "confirmed",
      locationId: "loc-1",
    },
    {
      coachId: "zach-lemunyon",
      date: TEST_DATE,
      startTime: "18:00",
      endTime: "19:00",
      status: "confirmed",
      locationId: "loc-1",
    },
    {
      coachId: "zach-lemunyon",
      date: TEST_DATE,
      startTime: "19:00",
      endTime: "20:00",
      status: "confirmed",
      locationId: "loc-1",
    },
  ];

  const slots90 = availability.getAvailableSlots({
    coach: TEST_COACH,
    locationId: "loc-1",
    date: TEST_DATE,
    durationMinutes: 90,
    existingBookings,
    overrideWindows: CLINIC_WINDOWS,
    slotCapacity: 1,
    slotStepMinutes: availability.resolvePopUpSlotStepMinutes(
      undefined,
      -1,
      90
    ),
  });
  const open90 = slots90.filter((s) => s.available);
  assert.deepEqual(
    open90.map((s) => `${s.startTime}-${s.endTime}`),
    ["15:00-16:30"]
  );
  assert.equal(open90[0].label, "3:00 PM");

  const slots60 = availability.getAvailableSlots({
    coach: TEST_COACH,
    locationId: "loc-1",
    date: TEST_DATE,
    durationMinutes: 60,
    existingBookings,
    overrideWindows: CLINIC_WINDOWS,
    slotCapacity: 1,
    slotStepMinutes: availability.resolvePopUpSlotStepMinutes(
      undefined,
      -1,
      60
    ),
  });
  const open60 = slots60.filter((s) => s.available);
  assert.deepEqual(
    open60.map((s) => `${s.startTime}-${s.endTime}`),
    ["15:00-16:00"]
  );
  assert.equal(open60[0].label, "3:00 PM");
});

test("Empty block in Match lesson mode preserves clean back-to-back grid", () => {
  const slots60 = availability.getAvailableSlots({
    coach: TEST_COACH,
    locationId: "loc-1",
    date: TEST_DATE,
    durationMinutes: 60,
    existingBookings: [],
    overrideWindows: [{ startTime: "12:30", endTime: "16:30" }],
    slotCapacity: 1,
    slotStepMinutes: availability.resolvePopUpSlotStepMinutes(
      undefined,
      -1,
      60
    ),
  });
  assert.deepEqual(
    slots60.filter((s) => s.available).map((s) => s.startTime),
    ["12:30", "13:30", "14:30", "15:30"]
  );

  const slots90 = availability.getAvailableSlots({
    coach: TEST_COACH,
    locationId: "loc-1",
    date: TEST_DATE,
    durationMinutes: 90,
    existingBookings: [],
    overrideWindows: [{ startTime: "12:30", endTime: "16:30" }],
    slotCapacity: 1,
    slotStepMinutes: availability.resolvePopUpSlotStepMinutes(
      undefined,
      -1,
      90
    ),
  });
  assert.deepEqual(
    slots90.filter((s) => s.available).map((s) => s.startTime),
    ["12:30", "14:00"]
  );
});

test("Middle booking splits window into two independent gaps", () => {
  const existingBookings = [
    {
      coachId: "zach-lemunyon",
      date: TEST_DATE,
      startTime: "14:00",
      endTime: "15:30",
      status: "confirmed",
      locationId: "loc-1",
    },
  ];

  const slots90 = availability.getAvailableSlots({
    coach: TEST_COACH,
    locationId: "loc-1",
    date: TEST_DATE,
    durationMinutes: 90,
    existingBookings,
    overrideWindows: [{ startTime: "12:30", endTime: "16:30" }],
    slotCapacity: 1,
    slotStepMinutes: 90,
  });
  assert.deepEqual(
    slots90.filter((s) => s.available).map((s) => `${s.startTime}-${s.endTime}`),
    ["12:30-14:00"]
  );

  const slots60 = availability.getAvailableSlots({
    coach: TEST_COACH,
    locationId: "loc-1",
    date: TEST_DATE,
    durationMinutes: 60,
    existingBookings,
    overrideWindows: [{ startTime: "12:30", endTime: "16:30" }],
    slotCapacity: 1,
    slotStepMinutes: 60,
  });
  assert.deepEqual(
    slots60.filter((s) => s.available).map((s) => `${s.startTime}-${s.endTime}`),
    ["12:30-13:30", "15:30-16:30"]
  );
});

test("Small-group class keeps fixed start times and decrements remaining spots", () => {
  const existingBookings = [
    {
      coachId: "zach-lemunyon",
      date: TEST_DATE,
      startTime: "12:30",
      endTime: "13:30",
      status: "confirmed",
      locationId: "loc-1",
    },
  ];

  const slots = availability.getAvailableSlots({
    coach: TEST_COACH,
    locationId: "loc-1",
    date: TEST_DATE,
    durationMinutes: 60,
    existingBookings,
    overrideWindows: [{ startTime: "12:30", endTime: "14:30" }],
    slotCapacity: 4,
    slotStepMinutes: 60,
  });
  assert.deepEqual(
    slots.map((s) => s.startTime),
    ["12:30", "13:30"]
  );
  assert.equal(slots[0].available, true);
  assert.equal(slots[0].spotsRemaining, 3);
  assert.equal(slots[1].available, true);
  assert.equal(slots[1].spotsRemaining, 4);
});
