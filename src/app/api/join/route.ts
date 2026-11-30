import { NextRequest, NextResponse } from "next/server";
import { addSubmission, listSubmissions } from "@/lib/importer";

export async function GET() {
  return NextResponse.json({ submissions: listSubmissions() });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      type?: "coach" | "gym";
      name?: string;
      email?: string;
      city?: string;
      state?: string;
      gymOrUrl?: string;
      details?: string;
    };

    if (!body.name?.trim() || !body.email?.trim()) {
      return NextResponse.json(
        { error: "Name and email are required." },
        { status: 400 }
      );
    }

    const created = addSubmission({
      id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: body.type === "gym" ? "gym" : "coach",
      name: body.name.trim(),
      email: body.email.trim(),
      city: body.city?.trim() || "New Jersey",
      state: body.state?.trim() || "NJ",
      gymOrUrl: body.gymOrUrl?.trim() || "",
      details: body.details?.trim() || "",
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({ submission: created });
  } catch {
    return NextResponse.json(
      { error: "Unable to submit right now." },
      { status: 500 }
    );
  }
}
