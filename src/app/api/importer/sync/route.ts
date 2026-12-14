import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import {
  dbListGymSources,
  dbListImportedListings,
  dbReplaceListingsForSource,
  dbUpsertGymSource,
} from "@/lib/supabaseDb";
import {
  discoverAddressForUrl,
  geocodeLocation,
  syncExternalSourceLive,
} from "@/lib/importer";

async function runSync(sourceId?: string) {
  const [allSources, allListings] = await Promise.all([
    dbListGymSources(),
    dbListImportedListings(false),
  ]);
  const targets = sourceId
    ? allSources.filter((s) => s.id === sourceId)
    : allSources;

  const synced = [];
  for (const src of targets) {
    const existingForSource = allListings.filter((l) => l.sourceId === src.id);
    const hiddenKeys = new Set(
      existingForSource
        .filter((l) => l.status === "hidden")
        .flatMap((l) => [
          l.id,
          `${l.title.trim().toLowerCase()}|${l.externalUrl.trim().toLowerCase()}`,
        ])
    );
    const result = await syncExternalSourceLive(src, existingForSource);

    // If address is still "United States" / "US", actively try discovering it from the site/homepage
    let missingAddress =
      !result.source.city ||
      result.source.city.trim().toLowerCase() === "united states" ||
      !result.source.state ||
      result.source.state.trim().toUpperCase() === "US";

    if (missingAddress) {
      const urlsToCheck = [
        result.source.sourceUrl,
        ...(result.source.extraUrls || []),
      ];
      for (const candidateUrl of urlsToCheck) {
        const found = await discoverAddressForUrl(candidateUrl);
        if (found.city && found.state) {
          result.source.city = found.city;
          result.source.state = found.state;
          result.source.address =
            found.address || `${found.city}, ${found.state}`;
          const coords = await geocodeLocation(found.city, found.state);
          result.source.lat = coords.lat;
          result.source.lng = coords.lng;
          missingAddress = false;
          break;
        }
      }
    }

    if (missingAddress) {
      result.source.status = "needs_review";
      if (!result.source.lastSyncSummary.includes("Missing address")) {
        result.source.lastSyncSummary = `${result.source.lastSyncSummary} · ⚠️ Missing address — flagged for review (held from publishing)`;
      }
    } else if (result.source.status === "needs_review") {
      result.source.status = "active";
    }

    const baseListings =
      result.listings.length > 0 ? result.listings : existingForSource;
    const preservedListings = baseListings.map((l) => {
      const key = `${l.title.trim().toLowerCase()}|${l.externalUrl
        .trim()
        .toLowerCase()}`;
      const withLocation = {
        ...l,
        city: result.source.city,
        state: result.source.state,
        address: result.source.address,
      };
      if (hiddenKeys.has(l.id) || hiddenKeys.has(key)) {
        return { ...withLocation, status: "hidden" as const };
      }
      if (missingAddress) {
        return { ...withLocation, status: "pending_review" as const };
      }
      return withLocation;
    });

    await dbUpsertGymSource(result.source);
    if (preservedListings.length > 0) {
      await dbReplaceListingsForSource(src.id, preservedListings);
    }
    synced.push({
      source: result.source,
      syncedCount: result.syncedCount,
      summary: result.summary,
    });
  }

  const [freshSources, freshListings] = await Promise.all([
    dbListGymSources(),
    dbListImportedListings(false),
  ]);

  return { synced, sources: freshSources, listings: freshListings };
}

/**
 * Triggered automatically every night at 3:00 AM ET (8:00 AM UTC) via Vercel Cron (vercel.json)
 * to catch newly posted college cheer clinics on Linktrees & keep gym portals fresh.
 */
export async function GET(request: NextRequest) {
  try {
    const cronSecret = process.env.CRON_SECRET?.trim();
    const authHeader = request.headers.get("authorization") || "";
    const isCronAuthorized =
      Boolean(cronSecret) && authHeader === `Bearer ${cronSecret}`;

    if (!isCronAuthorized) {
      const auth = await verifyRequestUser(request);
      if (!auth.ok) {
        return NextResponse.json({ error: auth.error }, { status: auth.status });
      }
      if (!auth.isAdmin) {
        return NextResponse.json(
          { error: "Admin or Cron authorization required." },
          { status: 403 }
        );
      }
    }

    const data = await runSync();
    return NextResponse.json(data);
  } catch (err) {
    console.error("Cron importer sync error:", err);
    return NextResponse.json({ error: "Sync failed" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyRequestUser(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!auth.isAdmin) {
      return NextResponse.json(
        { error: "Admin access required to trigger portal sync." },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      sourceId?: string;
    };

    const data = await runSync(body.sourceId);
    return NextResponse.json(data);
  } catch (err) {
    console.error("Importer sync error:", err);
    return NextResponse.json({ error: "Sync failed" }, { status: 500 });
  }
}
