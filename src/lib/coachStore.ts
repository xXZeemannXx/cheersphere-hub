import fs from "fs";
import os from "os";
import path from "path";
import { COACHES } from "./data";
import { Coach } from "./types";

const DATA_DIR =
  process.env.NETLIFY || process.env.VERCEL
    ? path.join(os.tmpdir(), "cheersphere-hub-data")
    : path.join(process.cwd(), "data");
const COACHES_FILE = path.join(DATA_DIR, "coaches.json");

let memCoaches: Coach[] | null = null;

function withDefaultPaymentInstructions(coaches: Coach[]): Coach[] {
  return coaches.map((c) => ({
    ...c,
    paymentInstructions:
      c.paymentInstructions ||
      `Venmo ${c.instagram || "@" + c.slug} · Zelle ${c.email} · Cash at lesson`,
  }));
}

function ensureCoaches(): Coach[] {
  if (memCoaches) return memCoaches;
  const defaults = withDefaultPaymentInstructions(COACHES);
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(COACHES_FILE)) {
      fs.writeFileSync(COACHES_FILE, JSON.stringify(defaults, null, 2), "utf-8");
      memCoaches = defaults;
      return defaults;
    }
    const parsed = JSON.parse(fs.readFileSync(COACHES_FILE, "utf-8")) as Coach[];
    memCoaches = parsed;
    return parsed;
  } catch {
    memCoaches = defaults;
    return defaults;
  }
}

function saveCoaches(coaches: Coach[]): void {
  memCoaches = coaches;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(COACHES_FILE, JSON.stringify(coaches, null, 2), "utf-8");
  } catch {
    // Keep memory cache
  }
}

export const PINNED_FOUNDER_COACH_ID = "zach-lemunyon";

export function sortCoachesFounderFirst(coaches: Coach[]): Coach[] {
  return [...coaches].sort((a, b) => {
    const aPinned =
      a.id === PINNED_FOUNDER_COACH_ID || a.slug === PINNED_FOUNDER_COACH_ID;
    const bPinned =
      b.id === PINNED_FOUNDER_COACH_ID || b.slug === PINNED_FOUNDER_COACH_ID;
    if (aPinned && !bPinned) return -1;
    if (!aPinned && bPinned) return 1;
    return 0;
  });
}

export function listLiveCoaches(): Coach[] {
  return sortCoachesFounderFirst(ensureCoaches());
}

export function getLiveCoachById(idOrSlug: string): Coach | undefined {
  return ensureCoaches().find((c) => c.id === idOrSlug || c.slug === idOrSlug);
}

export function updateLiveCoach(
  id: string,
  patch: Partial<Coach>
): Coach | undefined {
  const all = ensureCoaches();
  const idx = all.findIndex((c) => c.id === id || c.slug === id);
  if (idx === -1) return undefined;
  all[idx] = { ...all[idx], ...patch };
  saveCoaches(all);
  return all[idx];
}

export function addLiveCoach(coach: Coach): Coach {
  const all = ensureCoaches();
  const idx = all.findIndex((c) => c.id === coach.id || c.slug === coach.slug);
  if (idx >= 0) {
    all[idx] = coach;
  } else {
    all.push(coach);
  }
  saveCoaches(all);
  return coach;
}
