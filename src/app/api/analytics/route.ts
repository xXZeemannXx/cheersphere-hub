import fs from "fs";
import os from "os";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import {
  dbReadAnalytics,
  dbSaveAnalytics,
  PlatformAnalyticsData,
} from "@/lib/supabaseDb";

type AnalyticsData = PlatformAnalyticsData;

const DATA_DIR =
  process.env.VERCEL || process.env.NETLIFY
    ? path.join(os.tmpdir(), "cheersphere-hub-data")
    : path.join(process.cwd(), "data");
const ANALYTICS_FILE = path.join(DATA_DIR, "analytics.json");

let memAnalytics: AnalyticsData | null = null;

function readAnalytics(): AnalyticsData {
  if (memAnalytics) return memAnalytics;
  const empty: AnalyticsData = { outboundClicks30d: 0, unmetSearches: [] };
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(ANALYTICS_FILE)) {
      memAnalytics = empty;
      return empty;
    }
    memAnalytics = JSON.parse(
      fs.readFileSync(ANALYTICS_FILE, "utf-8")
    ) as AnalyticsData;
    return memAnalytics;
  } catch {
    memAnalytics = empty;
    return empty;
  }
}

function saveAnalytics(data: AnalyticsData): void {
  memAnalytics = data;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch {
    // Keep memory cache
  }
}

export async function GET() {
  const fromDb = await dbReadAnalytics();
  return NextResponse.json(fromDb || readAnalytics());
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      type?: "referral_click" | "unmet_search";
      query?: string;
    };
    const data = (await dbReadAnalytics()) || readAnalytics();

    if (body.type === "referral_click") {
      data.outboundClicks30d += 1;
      saveAnalytics(data);
      await dbSaveAnalytics(data);
    } else if (body.type === "unmet_search" && body.query?.trim()) {
      const q = body.query.trim();
      const existing = data.unmetSearches.find(
        (u) => u.query.toLowerCase() === q.toLowerCase()
      );
      if (existing) {
        existing.searches += 1;
        existing.lastSearchedAt = new Date().toISOString();
      } else {
        data.unmetSearches.unshift({
          query: q,
          searches: 1,
          lastSearchedAt: new Date().toISOString(),
        });
      }
      data.unmetSearches = data.unmetSearches
        .sort((a, b) => b.searches - a.searches)
        .slice(0, 10);
      saveAnalytics(data);
      await dbSaveAnalytics(data);
    }

    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
