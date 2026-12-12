import { NextResponse } from "next/server";
import { getSupabaseServerAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

function classifySupabaseKey(key?: string): string {
  if (!key) return "missing";
  if (key.startsWith("sb_secret_")) return "sb_secret";
  if (key.startsWith("sb_publishable_")) return "sb_publishable (WRONG - this is anon/public key!)";
  if (key.startsWith("eyJ")) {
    try {
      const payload = JSON.parse(
        Buffer.from(key.split(".")[1] || "", "base64url").toString("utf8")
      ) as { role?: string };
      return `jwt:${payload.role || "unknown"}`;
    } catch {
      return "jwt:unreadable";
    }
  }
  return "other";
}

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  const admin = getSupabaseServerAdmin();
  if (!admin) {
    return NextResponse.json(
      {
        ok: false,
        hasUrl: Boolean(url),
        anonKeyType: classifySupabaseKey(anonKey),
        serviceKeyType: classifySupabaseKey(serviceKey),
      },
      { status: 503 }
    );
  }

  const tables: Record<
    string,
    { ok: boolean; count?: number; code?: string; error?: string }
  > = {};
  for (const tbl of ["coaches", "locations", "bookings", "app_analytics", "gym_sources"]) {
    const res = await admin.from(tbl).select("id").limit(5);
    tables[tbl] = res.error
      ? { ok: false, code: res.error.code, error: res.error.message }
      : { ok: true, count: res.data?.length ?? 0 };
  }

  const allOk = Object.values(tables).every((t) => t.ok);
  return NextResponse.json(
    {
      ok: allOk,
      hasUrl: Boolean(url),
      anonKeyType: classifySupabaseKey(anonKey),
      serviceKeyType: classifySupabaseKey(serviceKey),
      tables,
    },
    { status: allOk ? 200 : 503 }
  );
}
