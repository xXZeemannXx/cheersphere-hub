import { NextRequest, NextResponse } from "next/server";
import { dbGetBookingById, dbListBookings } from "@/lib/supabaseDb";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const coachId = searchParams.get("coachId");
  const email = searchParams.get("email");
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
  if (email && email.trim()) {
    const normEmail = email.trim().toLowerCase();
    bookings = bookings.filter(
      (b) => b.contactEmail?.trim().toLowerCase() === normEmail
    );
  }

  return NextResponse.json({ bookings });
}
