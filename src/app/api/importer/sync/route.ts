import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import {
  listGymSources,
  listImportedListings,
  syncGymSourceById,
} from "@/lib/importer";

export async function GET() {
  const sources = listGymSources();
  const results = [];
  for (const s of sources) {
    results.push(await syncGymSourceById(s.id));
  }
  return NextResponse.json({
    synced: results,
    sources: listGymSources(),
    listings: listImportedListings(false),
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
        { error: "Admin access required to trigger portal sync." },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      sourceId?: string;
    };

    if (body.sourceId) {
      const result = await syncGymSourceById(body.sourceId);
      return NextResponse.json({
        synced: [result],
        sources: listGymSources(),
        listings: listImportedListings(false),
      });
    }

    // Sync all active sources (also works for nightly Vercel Cron)
    const sources = listGymSources();
    const results = [];
    for (const s of sources) {
      results.push(await syncGymSourceById(s.id));
    }

    return NextResponse.json({
      synced: results,
      sources: listGymSources(),
      listings: listImportedListings(false),
    });
  } catch (err) {
    console.error("Importer sync error:", err);
    return NextResponse.json({ error: "Sync failed" }, { status: 500 });
  }
}
