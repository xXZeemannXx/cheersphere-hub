import { NextRequest, NextResponse } from "next/server";
import { getBookingById, listBookings } from "@/lib/store";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const coachId = searchParams.get("coachId");
  const code = searchParams.get("code");

  if (code) {
    const booking = getBookingById(code.trim());
    if (!booking) {
      return NextResponse.json(
        { error: "No booking found with that confirmation code." },
        { status: 404 }
      );
    }
    return NextResponse.json({ booking });
  }

  let bookings = listBookings();
  if (coachId && coachId !== "all") {
    bookings = bookings.filter((b) => b.coachId === coachId);
  }

  return NextResponse.json({ bookings });
}
