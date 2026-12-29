import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import {
  dbDeleteGymSource,
  dbListGymSources,
  dbListImportedListings,
  dbReplaceListingsForSource,
  dbUpsertGymSource,
  dbUpsertImportedListings,
} from "@/lib/supabaseDb";
import {
  addGymSource,
  deleteGymSource,
  detectPlatformFromUrl,
  geocodeLocation,
  listImportedListings,
  syncExternalSourceLive,
  syncGymSourceById,
  toggleSourceAutoPublish,
  updateListingStatus,
} from "@/lib/importer";
import {
  cleanDerivedGymName,
  normalizeStreetAddressKey,
} from "@/lib/importerHygiene";
import {
  isExpiredDatedListing,
  isNonOfferingTitle,
  normalizeSpotsLabel,
} from "@/lib/listingHygiene";

function normalizeSourceUrlKey(raw?: string): string {
  if (!raw) return "";
  try {
    const u = new URL(raw.trim());
    return `${u.hostname.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "").toLowerCase()}`;
  } catch {
    return raw.trim().toLowerCase().replace(/\/+$/, "");
  }
}

function hasMissingAddress(src: { city?: string; state?: string }): boolean {
  const c = (src.city || "").trim().toLowerCase();
  const s = (src.state || "").trim().toUpperCase();
  return !c || c === "united states" || !s || s === "US";
}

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
        resolvedGymName = cleanDerivedGymName(
          rawLabel
            .replace(/\b\w/g, (c) => c.toUpperCase())
            .trim(),
          normalizedUrl
        );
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

    const existingSources = await dbListGymSources();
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

    // Deduplicate against existing gym sources by normalized URL/extraUrls OR street address
    const incomingUrlKey = normalizeSourceUrlKey(normalizedUrl);
    const incomingAddrKey = normalizeStreetAddressKey(
      syncResult.source.address,
      syncResult.source.city,
      syncResult.source.state
    );
    const duplicateSource = existingSources.find((ex) => {
      if (ex.id === syncResult.source.id) return false;
      const exPrimary = normalizeSourceUrlKey(ex.sourceUrl);
      if (incomingUrlKey && exPrimary === incomingUrlKey) return true;
      if (
        incomingUrlKey &&
        (ex.extraUrls || []).some(
          (extra) => normalizeSourceUrlKey(extra) === incomingUrlKey
        )
      ) {
        return true;
      }
      if (incomingAddrKey) {
        const exAddrKey = normalizeStreetAddressKey(
          ex.address,
          ex.city,
          ex.state
        );
        if (exAddrKey && exAddrKey === incomingAddrKey) return true;
      }
      return false;
    });

    if (duplicateSource) {
      const mergedExtras = Array.from(
        new Set([...(duplicateSource.extraUrls || []), normalizedUrl])
      ).filter(
        (u) => normalizeSourceUrlKey(u) !== normalizeSourceUrlKey(duplicateSource.sourceUrl)
      );
      const updatedExisting = {
        ...duplicateSource,
        extraUrls: mergedExtras.length > 0 ? mergedExtras : undefined,
        lastSyncedAt: new Date().toISOString(),
        lastSyncSummary: `Merged duplicate URL into existing gym source (${duplicateSource.gymName}).`,
      };
      await dbUpsertGymSource(updatedExisting);
      deleteGymSource(source.id);
      return NextResponse.json({
        source: updatedExisting,
        deduplicated: true,
        mergedIntoId: duplicateSource.id,
        syncedCount: 0,
        summary: `Merged URL into existing gym source "${duplicateSource.gymName}" (matching URL or street address).`,
        listings: await dbListImportedListings(false),
      });
    }

    const allLocalListings = listImportedListings(false);
    let sourceListings = allLocalListings
      .filter((l) => l.sourceId === source.id)
      .filter(
        (l) =>
          !isNonOfferingTitle(l.title, l.externalUrl) &&
          !isExpiredDatedListing(l.title, l.externalUrl)
      )
      .map((l) => ({
        ...l,
        priceLabel: normalizeSpotsLabel(l.priceLabel),
      }));

    // If the importer couldn't detect a real city/address, flag for review & hold listings from publishing!
    if (hasMissingAddress(syncResult.source)) {
      syncResult.source.status = "needs_review";
      if (!syncResult.source.lastSyncSummary.includes("Missing address")) {
        syncResult.source.lastSyncSummary = `${syncResult.source.lastSyncSummary} · ⚠️ Missing address — flagged for review (held from publishing)`;
        syncResult.summary = syncResult.source.lastSyncSummary;
      }
      sourceListings = sourceListings.map((l) => ({
        ...l,
        status: "pending_review" as const,
      }));
    }

    await dbUpsertGymSource(syncResult.source);
    await dbUpsertImportedListings(sourceListings);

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
      action?: "update_source" | "update_listing";
      listingId?: string;
      status?: "published" | "pending_review" | "hidden";
      title?: string;
      externalUrl?: string;
      priceLabel?: string;
      scheduleNote?: string;
      sourceId?: string;
      autoPublish?: boolean;
      gymName?: string;
      city?: string;
      state?: string;
      address?: string;
      sourceUrl?: string;
      extraUrls?: string[];
    };

    // 1. Edit an existing GymSource (name, location, primary URL, or add/remove extra links!) + re-sync
    if (body.action === "update_source" && body.sourceId) {
      const allSources = await dbListGymSources();
      const existing = allSources.find((s) => s.id === body.sourceId);
      if (!existing) {
        return NextResponse.json({ error: "Source not found" }, { status: 404 });
      }

      let nextUrl = (body.sourceUrl ?? existing.sourceUrl).trim();
      if (nextUrl && !/^https?:\/\//i.test(nextUrl)) {
        nextUrl = `https://${nextUrl}`;
      }
      const nextExtraUrls = Array.isArray(body.extraUrls)
        ? body.extraUrls
            .map((u) => u.trim())
            .filter(Boolean)
            .map((u) => (/^https?:\/\//i.test(u) ? u : `https://${u}`))
            .filter((u) => u !== nextUrl)
        : existing.extraUrls;

      const nextCity = (body.city ?? existing.city).trim() || existing.city;
      const nextState =
        (body.state ?? existing.state).trim().toUpperCase() || existing.state;
      const nextAddress =
        (body.address ?? existing.address).trim() ||
        `${nextCity}, ${nextState}`;

      let lat = existing.lat;
      let lng = existing.lng;
      if (nextCity !== existing.city || nextState !== existing.state) {
        const coords = await geocodeLocation(nextCity, nextState);
        lat = coords.lat;
        lng = coords.lng;
      }

      const editedSource = {
        ...existing,
        gymName: (body.gymName ?? existing.gymName).trim() || existing.gymName,
        city: nextCity,
        state: nextState,
        address: nextAddress,
        lat,
        lng,
        sourceUrl: nextUrl || existing.sourceUrl,
        platform: detectPlatformFromUrl(nextUrl || existing.sourceUrl),
        extraUrls: nextExtraUrls && nextExtraUrls.length > 0 ? nextExtraUrls : undefined,
      };

      const allListings = await dbListImportedListings(false);
      const currentForSource = allListings.filter(
        (l) => l.sourceId === editedSource.id
      );
      const syncResult = await syncExternalSourceLive(
        editedSource,
        currentForSource
      );

      const stillMissingAddress = hasMissingAddress(syncResult.source);
      let finalListings = syncResult.listings.map((l) => ({
        ...l,
        gymName: syncResult.source.gymName,
        city: syncResult.source.city,
        state: syncResult.source.state,
        address: syncResult.source.address,
      }));

      if (stillMissingAddress) {
        syncResult.source.status = "needs_review";
        if (!syncResult.source.lastSyncSummary.includes("Missing address")) {
          syncResult.source.lastSyncSummary = `${syncResult.source.lastSyncSummary} · ⚠️ Missing address — flagged for review (held from publishing)`;
          syncResult.summary = syncResult.source.lastSyncSummary;
        }
        finalListings = finalListings.map((l) => ({
          ...l,
          status: "pending_review" as const,
        }));
      } else if (syncResult.source.autoPublish !== false) {
        // Real address provided — promote any held pending_review listings to published!
        finalListings = finalListings.map((l) =>
          l.status === "pending_review" ? { ...l, status: "published" as const } : l
        );
      }

      await dbUpsertGymSource(syncResult.source);
      if (finalListings.length > 0) {
        await dbReplaceListingsForSource(syncResult.source.id, finalListings);
      }

      const [sources, listings] = await Promise.all([
        dbListGymSources(),
        dbListImportedListings(false),
      ]);
      return NextResponse.json({
        source: syncResult.source,
        summary: syncResult.summary,
        sources,
        listings,
      });
    }

    // 2. Edit an individual ImportedListing (title, booking link, price, schedule note)
    if (body.action === "update_listing" && body.listingId) {
      const allListings = await dbListImportedListings(false);
      const existing = allListings.find((l) => l.id === body.listingId);
      if (!existing) {
        return NextResponse.json(
          { error: "Listing not found" },
          { status: 404 }
        );
      }
      let nextExtUrl = (body.externalUrl ?? existing.externalUrl).trim();
      if (nextExtUrl && !/^https?:\/\//i.test(nextExtUrl)) {
        nextExtUrl = `https://${nextExtUrl}`;
      }
      const updated = {
        ...existing,
        title: (body.title ?? existing.title).trim() || existing.title,
        externalUrl: nextExtUrl || existing.externalUrl,
        priceLabel:
          (body.priceLabel ?? existing.priceLabel).trim() ||
          existing.priceLabel,
        scheduleNote:
          body.scheduleNote !== undefined
            ? body.scheduleNote.trim()
            : existing.scheduleNote,
      };
      await dbUpsertImportedListings([updated]);
      return NextResponse.json({ listing: updated });
    }

    if (body.listingId && body.status) {
      const allListings = await dbListImportedListings(false);
      const existing = allListings.find((l) => l.id === body.listingId);
      const updated = existing
        ? { ...existing, status: body.status }
        : updateListingStatus(body.listingId, body.status);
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
