import fs from "fs";
import os from "os";
import path from "path";
import { LOCATIONS } from "./data";
import { GymLocation } from "./types";

const DATA_DIR =
  process.env.NETLIFY || process.env.VERCEL
    ? path.join(os.tmpdir(), "cheersphere-hub-data")
    : path.join(process.cwd(), "data");
const LOCATIONS_FILE = path.join(DATA_DIR, "locations.json");

let memLocations: GymLocation[] | null = null;

function ensureLocations(): GymLocation[] {
  if (memLocations) return memLocations;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(LOCATIONS_FILE)) {
      fs.writeFileSync(
        LOCATIONS_FILE,
        JSON.stringify(LOCATIONS, null, 2),
        "utf-8"
      );
      memLocations = [...LOCATIONS];
      return memLocations;
    }
    const parsed = JSON.parse(
      fs.readFileSync(LOCATIONS_FILE, "utf-8")
    ) as GymLocation[];
    memLocations = parsed;
    return parsed;
  } catch {
    memLocations = [...LOCATIONS];
    return memLocations;
  }
}

function saveLocations(locations: GymLocation[]): void {
  memLocations = locations;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(
      LOCATIONS_FILE,
      JSON.stringify(locations, null, 2),
      "utf-8"
    );
  } catch {
    // Keep memory cache on serverless
  }
}

export function listLiveLocations(): GymLocation[] {
  return ensureLocations();
}

export function getLiveLocationById(idOrSlug: string): GymLocation | undefined {
  return ensureLocations().find(
    (l) => l.id === idOrSlug || l.slug === idOrSlug
  );
}

export function addLiveLocation(location: GymLocation): GymLocation {
  const all = ensureLocations();
  const existingIdx = all.findIndex((l) => l.id === location.id);
  if (existingIdx >= 0) {
    all[existingIdx] = location;
  } else {
    all.push(location);
  }
  saveLocations(all);
  return location;
}
