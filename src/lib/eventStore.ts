import fs from "fs";
import path from "path";
import { PopUpEvent } from "./types";

const DATA_DIR = path.join(process.cwd(), ".data");
const EVENTS_FILE = path.join(DATA_DIR, "popup-events.json");

let memEvents: PopUpEvent[] | null = null;

function loadEvents(): PopUpEvent[] {
  if (memEvents) return memEvents;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(EVENTS_FILE)) {
      fs.writeFileSync(EVENTS_FILE, "[]", "utf-8");
      memEvents = [];
      return memEvents;
    }
    const raw = fs.readFileSync(EVENTS_FILE, "utf-8");
    memEvents = JSON.parse(raw) as PopUpEvent[];
    return memEvents;
  } catch {
    memEvents = [];
    return memEvents;
  }
}

function saveEvents(events: PopUpEvent[]): void {
  memEvents = events;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(EVENTS_FILE, JSON.stringify(events, null, 2), "utf-8");
  } catch {
    // Keep memory cache on read-only environments
  }
}

export function listLocalPopUpEvents(): PopUpEvent[] {
  return [...loadEvents()].sort((a, b) => a.date.localeCompare(b.date));
}

export function getLocalPopUpEvent(idOrSlug: string): PopUpEvent | undefined {
  return loadEvents().find((e) => e.id === idOrSlug || e.slug === idOrSlug);
}

export function upsertLocalPopUpEvent(event: PopUpEvent): PopUpEvent {
  const all = loadEvents();
  const idx = all.findIndex((e) => e.id === event.id);
  if (idx >= 0) {
    all[idx] = event;
  } else {
    all.unshift(event);
  }
  saveEvents(all);
  return event;
}

export function deleteLocalPopUpEvent(id: string): boolean {
  const all = loadEvents();
  const next = all.filter((e) => e.id !== id);
  if (next.length === all.length) return false;
  saveEvents(next);
  return true;
}
