import { NextRequest, NextResponse } from "next/server";
import { dbGetBookingById, dbListBookings } from "@/lib/supabaseDb";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const coachId = searchParams.get("coachId");
  const code = searchParams.get("code");

  if (code) {
    const booking = await dbGetBookingById(code.trim());
    if (!booking) {
      return NextResponse.json(
        { error: "No booking found with that confirmation code." },
        { status: 404 }
      );
    }
    return NextResponse.json({ booking });
  }

  let bookings = await dbListBookings();
  if (coachId && coachId !== "all") {
    bookings = bookings.filter((b) => b.coachId === coachId);
  }

  return NextResponse.json({ bookings });
}
