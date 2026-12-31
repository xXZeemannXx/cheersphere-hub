import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import { isPushConfigured, sendPushToUserId } from "@/lib/push";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await verifyRequestUser(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isPushConfigured()) {
    return NextResponse.json(
      { error: "Push notifications are not configured on the server yet." },
      { status: 503 }
    );
  }

  const result = await sendPushToUserId(auth.userId, {
    title: "CheerSphere Alerts Active",
    body: "You'll receive instant alerts for bookings, updates, and reminders.",
    url: auth.role === "coach" || auth.isAdmin ? "/dashboard?view=coach" : "/account",
    tag: "cheersphere-test",
    renotify: true,
  });

  if (result.sent === 0 && result.failed === 0) {
    return NextResponse.json(
      {
        error:
          "No active push subscription found for your account on this device. Try disabling and re-enabling alerts.",
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: result.sent > 0,
    sent: result.sent,
    failed: result.failed,
    removed: result.removed,
  });
}
