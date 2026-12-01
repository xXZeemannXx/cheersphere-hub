import { NextRequest, NextResponse } from "next/server";
import { dbGetCoachById, dbListCoaches, dbUpdateCoach } from "@/lib/supabaseDb";
import { Coach } from "@/lib/types";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (id) {
    const coach = await dbGetCoachById(id);
    if (!coach) {
      return NextResponse.json({ error: "Coach not found" }, { status: 404 });
    }
    return NextResponse.json({ coach });
  }
  return NextResponse.json({ coaches: await dbListCoaches() });
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      id?: string;
      patch?: Partial<Coach>;
    } & Partial<Coach>;
    const { id, patch, ...flatFields } = body;
    const resolvedPatch: Partial<Coach> = patch || flatFields;

    if (!id || Object.keys(resolvedPatch).length === 0) {
      return NextResponse.json(
        { error: "Coach id and fields to update are required" },
        { status: 400 }
      );
    }
    const updated = await dbUpdateCoach(id, resolvedPatch);
    if (!updated) {
      return NextResponse.json({ error: "Coach not found" }, { status: 404 });
    }
    return NextResponse.json({ coach: updated });
  } catch {
    return NextResponse.json(
      { error: "Unable to update coach settings" },
      { status: 500 }
    );
  }
}
