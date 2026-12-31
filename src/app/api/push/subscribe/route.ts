import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import { getSupabaseServerAdmin } from "@/lib/supabase";
import { dbListCoaches } from "@/lib/supabaseDb";
import { getVapidPublicKey, isPushConfigured } from "@/lib/push";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await verifyRequestUser(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let subscriptionCount = 0;
  const admin = getSupabaseServerAdmin();
  if (admin && auth.userId !== "local-dev") {
    const { count } = await admin
      .from("push_subscriptions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", auth.userId);
    subscriptionCount = count || 0;
  }

  return NextResponse.json({
    configured: isPushConfigured(),
    publicKey: getVapidPublicKey(),
    subscriptionCount,
  });
}

export async function POST(request: NextRequest) {
  const auth = await verifyRequestUser(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const admin = getSupabaseServerAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    endpoint?: string;
    keys?: { p256dh?: string; auth?: string };
    userAgent?: string;
  };

  const endpoint = body.endpoint?.trim() || "";
  const p256dh = body.keys?.p256dh?.trim() || "";
  const authKey = body.keys?.auth?.trim() || "";

  if (!endpoint.startsWith("https://") || !p256dh || !authKey) {
    return NextResponse.json(
      { error: "Valid push subscription endpoint and keys are required." },
      { status: 400 }
    );
  }

  let coachId: string | null = auth.linkedCoachId;
  if (!coachId) {
    try {
      const coaches = await dbListCoaches();
      const matched = coaches.find(
        (c) =>
          (c.ownerUserId && c.ownerUserId === auth.userId) ||
          (c.email || "").trim().toLowerCase() === auth.email
      );
      if (matched) coachId = matched.id;
    } catch {
      // Leave coachId null if lookup fails
    }
  }

  const { error } = await admin.from("push_subscriptions").upsert(
    {
      user_id: auth.userId,
      email: auth.email.toLowerCase(),
      role: auth.role,
      coach_id: coachId,
      endpoint,
      p256dh,
      auth: authKey,
      user_agent: (body.userAgent || "").slice(0, 500) || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" }
  );

  if (error) {
    console.error("Failed to save push subscription:", error);
    return NextResponse.json(
      { error: "Unable to save push subscription." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const auth = await verifyRequestUser(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const admin = getSupabaseServerAdmin();
  if (!admin) {
    return NextResponse.json({ ok: true });
  }

  const body = (await request.json().catch(() => ({}))) as {
    endpoint?: string;
  };
  const endpoint = body.endpoint?.trim();

  let query = admin
    .from("push_subscriptions")
    .delete()
    .eq("user_id", auth.userId);
  if (endpoint) {
    query = query.eq("endpoint", endpoint);
  }

  const { error } = await query;
  if (error) {
    console.error("Failed to delete push subscription:", error);
    return NextResponse.json(
      { error: "Unable to remove push subscription." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
