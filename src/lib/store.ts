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

const SEED_BOOKINGS: Booking[] = [];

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
