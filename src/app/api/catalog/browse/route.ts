import { NextRequest, NextResponse } from "next/server";
import { queryBrowsePage } from "@/lib/catalogQuery";

export const dynamic = "force-dynamic";

function parseFiniteNumber(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const result = await queryBrowsePage({
      q: searchParams.get("q") || undefined,
      category: searchParams.get("category") || undefined,
      type: searchParams.get("type") || undefined,
      locationId: searchParams.get("locationId") || undefined,
      state: searchParams.get("state") || undefined,
      lat: parseFiniteNumber(searchParams.get("lat")),
      lng: parseFiniteNumber(searchParams.get("lng")),
      radiusMiles: parseFiniteNumber(searchParams.get("radiusMiles")),
      page: parseFiniteNumber(searchParams.get("page")) || 1,
      pageSize: parseFiniteNumber(searchParams.get("pageSize")) || 20,
      includeMapPins: searchParams.get("includeMapPins") === "1",
    });

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    });
  } catch (err) {
    console.error("GET /api/catalog/browse error:", err);
    return NextResponse.json(
      { error: "Unable to load browse catalog." },
      { status: 500 }
    );
  }
}
