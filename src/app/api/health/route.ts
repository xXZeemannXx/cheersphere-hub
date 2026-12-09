import { NextResponse } from "next/server";
import { getSupabaseServerAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const hasUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const hasAnonKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const hasServiceRoleKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

  const admin = getSupabaseServerAdmin();
  if (!admin) {
    return NextResponse.json({
      ok: false,
      hasUrl,
      hasAnonKey,
      hasServiceRoleKey,
      reason: "SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_URL is missing in Vercel Production env vars.",
    });
  }

  const tables: Record<string, { ok: boolean; count?: number; error?: string }> = {};
  for (const tbl of ["coaches", "locations", "bookings", "app_analytics", "gym_sources"]) {
    const res = await admin.from(tbl).select("id", { count: "exact", head: true });
    tables[tbl] = res.error
      ? { ok: false, error: res.error.message }
      : { ok: true, count: res.count ?? 0 };
  }

  return NextResponse.json({
    ok: Object.values(tables).some((t) => t.ok),
    hasUrl,
    hasAnonKey,
    hasServiceRoleKey,
    tables,
  });
}
