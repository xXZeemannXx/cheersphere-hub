import { NextRequest, NextResponse } from "next/server";
import { dbListLessonCredits } from "@/lib/supabaseDb";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const email = searchParams.get("email")?.trim().toLowerCase() || "";
    const coachId = searchParams.get("coachId")?.trim() || "";

    if (!email || !coachId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({
        credits: [],
        totalAvailableCents: 0,
      });
    }

    const credits = await dbListLessonCredits({
      parentEmail: email,
      coachId,
      status: "available",
    });

    const totalAvailableCents = credits.reduce(
      (sum, c) => sum + c.amountCents,
      0
    );

    return NextResponse.json({
      credits: credits.map((c) => ({
        id: c.id,
        amountCents: c.amountCents,
        createdAt: c.createdAt,
        expiresAt: c.expiresAt ?? null,
      })),
      totalAvailableCents,
    });
  } catch (err) {
    console.error("Fetch lesson credits error:", err);
    return NextResponse.json(
      { error: "Unable to check lesson credits." },
      { status: 500 }
    );
  }
}
