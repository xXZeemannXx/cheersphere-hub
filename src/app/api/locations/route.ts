import { NextRequest, NextResponse } from "next/server";
import {
  dbAddLocation,
  dbGetCoachById,
  dbListCoaches,
  dbListLocations,
} from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";
import { isProCoach } from "@/lib/coachTier";
import { GymLocation } from "@/lib/types";

async function geocodeAddress(
  fullAddress: string
): Promise<{ lat: number; lng: number }> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
      fullAddress
    )}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "CheerSphereHub/1.0 (https://cheersphere-hub.vercel.app)",
      },
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) {
      const data = (await res.json()) as { lat?: string; lon?: string }[];
      if (data[0]?.lat && data[0]?.lon) {
        return { lat: Number(data[0].lat), lng: Number(data[0].lon) };
      }
    }
  } catch {
    // Fallback to neutral US coordinates if geocoder is offline
  }
  return { lat: 40.25, lng: -74.28 };
}

export async function GET() {
  return NextResponse.json({ locations: await dbListLocations() });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyRequestUser(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!auth.isAdmin && auth.role !== "coach" && auth.role !== "gym") {
      return NextResponse.json(
        { error: "Only Coaches, Gyms, or Admins can add custom locations." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      name?: string;
      streetAddress?: string;
      city?: string;
      state?: string;
      zip?: string;
      waiverNote?: string;
      waiverUrl?: string;
      coachId?: string;
    };

    const name = body.name?.trim();
    const street = body.streetAddress?.trim();
    const city = body.city?.trim();
    const state = body.state?.trim().toUpperCase();
    const zip = body.zip?.trim() || "";

    // Enforce Pro tier gate for coaches adding custom/rented gym locations
    if (!auth.isAdmin && auth.role === "coach") {
      let coach = await dbGetCoachById(auth.linkedCoachId || body.coachId || "");
      if (!coach) {
        const allCoaches = await dbListCoaches();
        coach = allCoaches.find(
          (c) => c.email.trim().toLowerCase() === auth.email.toLowerCase()
        );
      }
      if (coach && !isProCoach(coach)) {
        return NextResponse.json(
          { error: "Custom/rented gym locations require CheerSphere Pro." },
          { status: 403 }
        );
      }
    }

    if (!name || !street || !city || !state) {
      return NextResponse.json(
        { error: "Gym name, street address, city, and state are required." },
        { status: 400 }
      );
    }

    // Server-side duplicate protection: reuse existing gym if same normalized name+city or street+city
    const existingLocs = await dbListLocations();
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const streetPref = (s: string) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .join(" ");
    const inNameNorm = norm(name);
    const inCityNorm = norm(city);
    const inStreetPref = streetPref(street);

    const matchedExisting = existingLocs.find((loc) => {
      const sameCity = norm(loc.city) === inCityNorm;
      const sameName = norm(loc.name) === inNameNorm;
      const sameStreet =
        inStreetPref.length >= 4 &&
        /^\d+/.test(inStreetPref) &&
        streetPref(loc.address) === inStreetPref;
      return (sameCity && sameName) || (sameCity && sameStreet);
    });

    if (matchedExisting) {
      return NextResponse.json(
        { location: matchedExisting, deduplicated: true },
        { status: 200 }
      );
    }

    const fullAddress = `${street}, ${city}, ${state}${zip ? ` ${zip}` : ""}`;
    const slugBase = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 36);
    const id = `custom-${slugBase}-${Date.now().toString(36).slice(-4)}`;
    const coords = await geocodeAddress(fullAddress);

    const newLocation: GymLocation = {
      id,
      slug: id,
      name,
      shortName: `${name} (${city}, ${state})`,
      address: fullAddress,
      city,
      state,
      zip,
      county: `${city}, ${state}`,
      lat: coords.lat,
      lng: coords.lng,
      description: `Rented / private training space added by coach at ${fullAddress}.`,
      amenities: ["Rented Training Space", "Private Lesson Access"],
      waiverNote:
        body.waiverNote?.trim() ||
        "A gym facility waiver is required prior to participating — check your confirmation email for check-in details.",
      waiverUrl: body.waiverUrl?.trim() || undefined,
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        fullAddress
      )}`,
      coachIds: body.coachId ? [body.coachId] : [],
    };

    const saved = await dbAddLocation(newLocation);
    return NextResponse.json({ location: saved }, { status: 201 });
  } catch (err) {
    console.error("Create location error:", err);
    return NextResponse.json(
      { error: "Unable to save custom gym location." },
      { status: 500 }
    );
  }
}
