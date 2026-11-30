import { NextRequest, NextResponse } from "next/server";
import {
  getLiveCoachById,
  listLiveCoaches,
  updateLiveCoach,
} from "@/lib/coachStore";
import { Coach } from "@/lib/types";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (id) {
    const coach = getLiveCoachById(id);
    if (!coach) {
      return NextResponse.json({ error: "Coach not found" }, { status: 404 });
    }
    return NextResponse.json({ coach });
  }
  return NextResponse.json({ coaches: listLiveCoaches() });
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      id?: string;
      patch?: Partial<Coach>;
    };
    if (!body.id || !body.patch) {
      return NextResponse.json(
        { error: "Coach id and patch are required" },
        { status: 400 }
      );
    }
    const updated = updateLiveCoach(body.id, body.patch);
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
