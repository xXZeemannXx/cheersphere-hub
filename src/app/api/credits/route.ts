import { NextRequest, NextResponse } from "next/server";
import { dbListCoaches, dbListLessonCredits } from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    if (searchParams.get("mine") === "1") {
      const auth = await verifyRequestUser(request);
      if (!auth.ok) {
        return NextResponse.json(
          { error: auth.error },
          { status: auth.status }
        );
      }

      const [credits, coaches] = await Promise.all([
        dbListLessonCredits({ parentEmail: auth.email }),
        dbListCoaches(),
      ]);

      const coachMap = new Map(
        coaches.map((c) => [c.id, { name: c.name, slug: c.slug }])
      );

      const now = Date.now();
      const normalized = credits.map((c) => {
        const coach = coachMap.get(c.coachId);
        const isExpired =
          c.status === "available" &&
          Boolean(c.expiresAt) &&
          new Date(c.expiresAt!).getTime() <= now;
        const effectiveStatus = isExpired ? "expired" : c.status;

        return {
          id: c.id,
          coachId: c.coachId,
          coachName: coach?.name || "CheerSphere Coach",
          coachSlug: coach?.slug || null,
          amountCents: c.amountCents,
          originalBookingId: c.originalBookingId,
          status: effectiveStatus,
          createdAt: c.createdAt,
          expiresAt: c.expiresAt ?? null,
        };
      });

      const available = normalized.filter((c) => c.status === "available");
      const totalAvailableCents = available.reduce(
        (sum, c) => sum + c.amountCents,
        0
      );

      return NextResponse.json({
        credits: normalized,
        totalAvailableCents,
        availableCount: available.length,
      });
    }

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
