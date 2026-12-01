import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import {
  addGymSource,
  deleteGymSource,
  detectPlatformFromUrl,
  geocodeLocation,
  listGymSources,
  listImportedListings,
  syncGymSourceById,
  toggleSourceAutoPublish,
  updateListingStatus,
} from "@/lib/importer";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const onlyPublished = searchParams.get("published") === "1";

  return NextResponse.json({
    sources: listGymSources(),
    listings: listImportedListings(onlyPublished),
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

    if (!body.gymName?.trim() || !body.sourceUrl?.trim()) {
      return NextResponse.json(
        { error: "Gym name and booking/website URL are required." },
        { status: 400 }
      );
    }

    let normalizedUrl = body.sourceUrl.trim();
    if (!/^https?:\/\//i.test(normalizedUrl)) {
      normalizedUrl = `https://${normalizedUrl}`;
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
      gymName: body.gymName.trim(),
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

    return NextResponse.json({
      source: syncResult.source,
      syncedCount: syncResult.syncedCount,
      summary: syncResult.summary,
      listings: listImportedListings(false),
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
      return NextResponse.json({ listing: updated });
    }

    if (body.sourceId && typeof body.autoPublish === "boolean") {
      const updated = toggleSourceAutoPublish(body.sourceId, body.autoPublish);
      if (!updated) {
        return NextResponse.json({ error: "Source not found" }, { status: 404 });
      }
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
  const removed = deleteGymSource(sourceId);
  if (!removed) {
    return NextResponse.json({ error: "Source not found" }, { status: 404 });
  }
  return NextResponse.json({
    removed: true,
    sources: listGymSources(),
    listings: listImportedListings(false),
  });
}
