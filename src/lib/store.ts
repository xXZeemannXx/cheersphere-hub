import fs from "fs";
import os from "os";
import path from "path";
import { Booking } from "./types";

const DATA_DIR =
  process.env.NETLIFY || process.env.VERCEL
    ? path.join(os.tmpdir(), "cheersphere-hub-data")
    : path.join(process.cwd(), "data");
const BOOKINGS_FILE = path.join(DATA_DIR, "bookings.json");

let memoryFallback: Booking[] | null = null;

function getFutureDateString(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

const SEED_BOOKINGS: Booking[] = [
  {
    id: "bk_seed_101",
    confirmationCode: "CS-8421",
    serviceId: "coed-stunting-zach",
    serviceTitle: "Coed Stunting",
    optionId: "zach-coed-60",
    durationMinutes: 60,
    priceCents: 13000,
    coachId: "zach-lemunyon",
    coachName: "Zach LeMunyon",
    coachPaymentMethods: ["Venmo", "Zelle", "Cash at Lesson"],
    locationId: "nj-premier-allstars",
    locationName: "NJ Premier Allstars",
    locationAddress: "1500 Campus Dr, Morganville, NJ 07751",
    date: getFutureDateString(2),
    startTime: "16:00",
    endTime: "17:00",
    athleteName: "Madison Keller",
    athleteAge: 16,
    athleteLevel: "Level 5 / College Prep",
    parentName: "Jennifer Keller",
    contactEmail: "j.keller@example.com",
    contactPhone: "(732) 555-0194",
    notes: "Working on toss-to-hands and extension lib for spring tryouts.",
    guardianAttested: true,
    waiverAcknowledged: true,
    status: "confirmed",
    paymentStatus: "pay_at_lesson",
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: "bk_seed_102",
    confirmationCode: "CS-8422",
    serviceId: "flyer-flexibility-antonella",
    serviceTitle: "Flyer Flexibility & Body Positions",
    optionId: "antonella-flex-60",
    durationMinutes: 60,
    priceCents: 4000,
    coachId: "antonella-rinaldo",
    coachName: "Antonella Rinaldo",
    coachPaymentMethods: ["Venmo", "Zelle", "Cash at Lesson"],
    locationId: "nj-premier-allstars",
    locationName: "NJ Premier Allstars",
    locationAddress: "1500 Campus Dr, Morganville, NJ 07751",
    date: getFutureDateString(3),
    startTime: "17:00",
    endTime: "18:00",
    athleteName: "Chloe Patel",
    athleteAge: 12,
    athleteLevel: "Level 3 Flyer",
    parentName: "Priya Patel",
    contactEmail: "priya.patel@example.com",
    contactPhone: "(908) 555-0148",
    notes: "Focusing on bow & arrow and left leg scorpion.",
    guardianAttested: true,
    waiverAcknowledged: true,
    status: "confirmed",
    paymentStatus: "pay_at_lesson",
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: "bk_seed_103",
    confirmationCode: "CS-8423",
    serviceId: "coed-flying-theodore",
    serviceTitle: "Coed Flying & College Tryout Prep",
    optionId: "theodore-coed-90",
    durationMinutes: 90,
    priceCents: 15000,
    coachId: "theodore-barr",
    coachName: "Theodore Barr",
    coachPaymentMethods: ["Venmo", "Zelle", "Cash at Lesson"],
    locationId: "world-cup-freehold",
    locationName: "World Cup All Stars",
    locationAddress: "1001 NJ-33, Freehold, NJ 07728",
    date: getFutureDateString(4),
    startTime: "16:30",
    endTime: "18:00",
    athleteName: "Ava Morales",
    athleteAge: 17,
    athleteLevel: "Level 6 / Collegiate Prep",
    parentName: "Carlos Morales",
    contactEmail: "cmorales@example.com",
    contactPhone: "(732) 555-0182",
    notes: "Preparing video clips for D1 coed clinics.",
    guardianAttested: true,
    waiverAcknowledged: true,
    status: "confirmed",
    paymentStatus: "pay_at_lesson",
    createdAt: new Date(Date.now() - 43200000).toISOString(),
  },
];

function ensureStore(): Booking[] {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(BOOKINGS_FILE)) {
      fs.writeFileSync(
        BOOKINGS_FILE,
        JSON.stringify(SEED_BOOKINGS, null, 2),
        "utf-8"
      );
      memoryFallback = [...SEED_BOOKINGS];
      return [...SEED_BOOKINGS];
    }
    const raw = fs.readFileSync(BOOKINGS_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Booking[];
    memoryFallback = parsed;
    return parsed;
  } catch {
    if (!memoryFallback) {
      memoryFallback = [...SEED_BOOKINGS];
    }
    return [...memoryFallback];
  }
}

function saveStore(bookings: Booking[]): void {
  memoryFallback = [...bookings];
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(BOOKINGS_FILE, JSON.stringify(bookings, null, 2), "utf-8");
  } catch {
    // Keep in-memory fallback if filesystem is read-only
  }
}

export function listBookings(): Booking[] {
  return ensureStore().sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function getBookingById(idOrCode: string): Booking | undefined {
  const all = ensureStore();
  return all.find(
    (b) =>
      b.id === idOrCode ||
      b.confirmationCode.toLowerCase() === idOrCode.toLowerCase()
  );
}

export function createBooking(booking: Booking): Booking {
  const all = ensureStore();
  all.unshift(booking);
  saveStore(all);
  return booking;
}

export function updateBooking(
  id: string,
  patch: Partial<Booking>
): Booking | undefined {
  const all = ensureStore();
  const idx = all.findIndex((b) => b.id === id);
  if (idx === -1) return undefined;
  all[idx] = { ...all[idx], ...patch };
  saveStore(all);
  return all[idx];
}
