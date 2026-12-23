import { NextRequest, NextResponse } from "next/server";
import { dbGetCoachById, dbListCoaches } from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";
import { isProCoach } from "@/lib/coachTier";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyRequestUser(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = (await request.json().catch(() => ({}))) as {
      coachId?: string;
    };

    const targetId = body.coachId || auth.linkedCoachId || "";
    let coach = targetId ? await dbGetCoachById(targetId) : undefined;
    if (!coach) {
      const all = await dbListCoaches();
      coach = all.find(
        (c) => c.email.trim().toLowerCase() === auth.email.toLowerCase()
      );
    }

    if (!coach) {
      return NextResponse.json({ error: "Coach not found." }, { status: 404 });
    }

    const ownsCoach =
      auth.isAdmin ||
      auth.linkedCoachId === coach.id ||
      (coach.ownerUserId
        ? coach.ownerUserId === auth.userId
        : coach.email.trim().toLowerCase() === auth.email.toLowerCase());

    if (!ownsCoach) {
      return NextResponse.json(
        { error: "Forbidden: you can only set up payouts for your own coach profile." },
        { status: 403 }
      );
    }

    if (!isProCoach(coach)) {
      return NextResponse.json(
        { error: "Stripe Connect payouts require CheerSphere Pro." },
        { status: 403 }
      );
    }

    return NextResponse.json({
      ok: true,
      stub: true,
      status: "coming_soon",
      message: "Stripe Connect coming soon — pilot setup in progress.",
    });
  } catch (err) {
    console.error("Stripe Connect onboarding stub error:", err);
    return NextResponse.json(
      { error: "Unable to start Stripe Connect setup." },
      { status: 500 }
    );
  }
}
