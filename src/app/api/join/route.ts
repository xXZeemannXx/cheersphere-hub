import { NextRequest, NextResponse } from "next/server";
import { dbAddSubmission, dbListSubmissions } from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";

export async function GET(request: NextRequest) {
  const auth = await verifyRequestUser(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  if (!auth.isAdmin) {
    return NextResponse.json(
      { error: "Admin access required to view submissions." },
      { status: 403 }
    );
  }
  return NextResponse.json({ submissions: await dbListSubmissions() });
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

    const created = await dbAddSubmission({
      id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: body.type === "gym" ? "gym" : "coach",
      name: body.name.trim(),
      email: body.email.trim(),
      city: body.city?.trim() || "United States",
      state: body.state?.trim() || "US",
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
