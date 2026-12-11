import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import {
  dbDeleteGymSource,
  dbListGymSources,
  dbListImportedListings,
  dbUpsertGymSource,
  dbUpsertImportedListings,
} from "@/lib/supabaseDb";
import {
  addGymSource,
  deleteGymSource,
  detectPlatformFromUrl,
  geocodeLocation,
  listImportedListings,
  syncGymSourceById,
  toggleSourceAutoPublish,
  updateListingStatus,
} from "@/lib/importer";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const onlyPublished = searchParams.get("published") === "1";

  const [sources, listings] = await Promise.all([
    dbListGymSources(),
    dbListImportedListings(onlyPublished),
  ]);

  return NextResponse.json({
    sources,
    listings,
  });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyRequestUser(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!auth.isAdmin) {
      return NextResponse.json(
        { error: "Admin access required to add gym portals." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      gymName?: string;
      city?: string;
      state?: string;
      address?: string;
      sourceUrl?: string;
      autoPublish?: boolean;
    };

    if (!body.sourceUrl?.trim()) {
      return NextResponse.json(
        { error: "Please paste a gym website, Linktree, or booking portal URL." },
        { status: 400 }
      );
    }

    let normalizedUrl = body.sourceUrl.trim();
    if (!/^https?:\/\//i.test(normalizedUrl)) {
      normalizedUrl = `https://${normalizedUrl}`;
    }

    // Derive a friendly gym name automatically if left blank
    let resolvedGymName = body.gymName?.trim() || "";
    if (!resolvedGymName) {
      try {
        const u = new URL(normalizedUrl);
        const slugPart = u.pathname
          .split("/")
          .filter(Boolean)
          .pop()
          ?.replace(/[-_]+/g, " ");
        const hostBase = u.hostname.replace(/^www\./i, "").split(".")[0];
        const rawLabel =
          u.hostname.includes("linktr.ee") && slugPart
            ? slugPart
            : slugPart && slugPart.length > 2
            ? `${hostBase} ${slugPart}`
            : hostBase;
        resolvedGymName = rawLabel
          .replace(/\b\w/g, (c) => c.toUpperCase())
          .trim();
      } catch {
        resolvedGymName = "Imported Gym Portal";
      }
    }

    // Parse "Frederick, MD" cleanly even if passed inside city
    let parsedCity = body.city?.trim() || "";
    let parsedState = body.state?.trim() || "";
    if (parsedCity.includes(",")) {
      const parts = parsedCity.split(",").map((p) => p.trim());
      parsedCity = parts[0] || parsedCity;
      if (parts[1]) parsedState = parts[1].toUpperCase();
    }
    if (!parsedCity) parsedCity = "United States";
    if (!parsedState) parsedState = "US";

    const coords = await geocodeLocation(parsedCity, parsedState);
    const platform = detectPlatformFromUrl(normalizedUrl);
    const source = addGymSource({
      gymName: resolvedGymName,
      city: parsedCity,
      state: parsedState,
      address: body.address?.trim() || `${parsedCity}, ${parsedState}`,
      lat: coords.lat,
      lng: coords.lng,
      platform,
      sourceUrl: normalizedUrl,
      autoPublish: body.autoPublish !== false,
    });

    const syncResult = await syncGymSourceById(source.id);
    // Re-geocode whenever iClassPro /locations or plain-text scraper auto-detected the real City & State!
    if (
      syncResult.source.city &&
      syncResult.source.city !== "United States" &&
      (parsedCity === "United States" ||
        syncResult.source.city !== parsedCity ||
        syncResult.source.state !== parsedState)
    ) {
      const refinedCoords = await geocodeLocation(
        syncResult.source.city,
        syncResult.source.state
      );
      syncResult.source.lat = refinedCoords.lat;
      syncResult.source.lng = refinedCoords.lng;
    }
    await dbUpsertGymSource(syncResult.source);
    const allLocalListings = listImportedListings(false);
    await dbUpsertImportedListings(
      allLocalListings.filter((l) => l.sourceId === source.id)
    );

    return NextResponse.json({
      source: syncResult.source,
      syncedCount: syncResult.syncedCount,
      summary: syncResult.summary,
      listings: await dbListImportedListings(false),
    });
  } catch (err) {
    console.error("Importer POST error:", err);
    return NextResponse.json(
      { error: "Failed to add and sync gym source." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await verifyRequestUser(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!auth.isAdmin) {
      return NextResponse.json(
        { error: "Admin access required to update gym listings." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      listingId?: string;
      status?: "published" | "pending_review" | "hidden";
      sourceId?: string;
      autoPublish?: boolean;
    };

    if (body.listingId && body.status) {
      const updated = updateListingStatus(body.listingId, body.status);
      if (!updated) {
        return NextResponse.json({ error: "Listing not found" }, { status: 404 });
      }
      await dbUpsertImportedListings([updated]);
      return NextResponse.json({ listing: updated });
    }

    if (body.sourceId && typeof body.autoPublish === "boolean") {
      const updated = toggleSourceAutoPublish(body.sourceId, body.autoPublish);
      if (!updated) {
        return NextResponse.json({ error: "Source not found" }, { status: 404 });
      }
      await dbUpsertGymSource(updated);
      return NextResponse.json({ source: updated });
    }

    return NextResponse.json({ error: "Invalid update request" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Update failed" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await verifyRequestUser(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  if (!auth.isAdmin) {
    return NextResponse.json(
      { error: "Admin access required to remove gym portals." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const sourceId = searchParams.get("sourceId");
  if (!sourceId) {
    return NextResponse.json({ error: "sourceId is required" }, { status: 400 });
  }
  deleteGymSource(sourceId);
  await dbDeleteGymSource(sourceId);
  const [sources, listings] = await Promise.all([
    dbListGymSources(),
    dbListImportedListings(false),
  ]);
  return NextResponse.json({
    removed: true,
    sources,
    listings,
  });
}
