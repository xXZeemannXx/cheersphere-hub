import { NextRequest, NextResponse } from "next/server";
import {
  dbGetBookingById,
  dbListBookings,
  dbListCoaches,
} from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const coachIdParam = searchParams.get("coachId");
  const emailParam = searchParams.get("email")?.trim().toLowerCase() || "";
  const codeParam = searchParams.get("code")?.trim() || "";

  // 1. Self-service confirmation code lookup (requires BOTH confirmation code AND matching booking email,
  //    or an authenticated Admin / assigned Coach / matching Parent)
  if (codeParam) {
    const booking = await dbGetBookingById(codeParam);
    if (!booking) {
      return NextResponse.json(
        { error: "No booking found with that confirmation code and email." },
        { status: 404 }
      );
    }

    const auth = await verifyRequestUser(request);
    const isAuthorizedJwt =
      auth.ok &&
      (auth.isAdmin ||
        auth.linkedCoachId === booking.coachId ||
        auth.email.toLowerCase() === booking.contactEmail.trim().toLowerCase());

    const emailMatches =
      Boolean(emailParam) &&
      emailParam === booking.contactEmail.trim().toLowerCase();

    if (!isAuthorizedJwt && !emailMatches) {
      return NextResponse.json(
        {
          error:
            "Please enter both your confirmation code and the email address used to book.",
        },
        { status: 403 }
      );
    }

    return NextResponse.json({ booking });
  }

  // 2. Listing bookings ALWAYS requires a verified Supabase session (server-side RBAC)
  const auth = await verifyRequestUser(request);
  if (!auth.ok) {
    return NextResponse.json(
      { error: "Authentication required to view bookings." },
      { status: 401 }
    );
  }

  const allBookings = await dbListBookings();

  // Admins may view all bookings (optionally filtered by coachId or email)
  if (auth.isAdmin) {
    let filtered = allBookings;
    if (coachIdParam && coachIdParam !== "all") {
      filtered = filtered.filter((b) => b.coachId === coachIdParam);
    }
    if (emailParam) {
      filtered = filtered.filter(
        (b) => b.contactEmail?.trim().toLowerCase() === emailParam
      );
    }
    return NextResponse.json({ bookings: filtered });
  }

  // Coaches may ONLY view bookings assigned to their own coach profile (plus any personal bookings made with their own email)
  const allCoaches = await dbListCoaches();
  const matchedCoach = allCoaches.find(
    (c) =>
      c.id === auth.linkedCoachId ||
      c.email.trim().toLowerCase() === auth.email.toLowerCase()
  );

  if (matchedCoach) {
    const scoped = allBookings.filter(
      (b) =>
        b.coachId === matchedCoach.id ||
        b.contactEmail?.trim().toLowerCase() === auth.email.toLowerCase()
    );
    return NextResponse.json({ bookings: scoped });
  }

  // Parents / Athletes / Gyms may ONLY view bookings matching their own verified account email
  const ownBookings = allBookings.filter(
    (b) => b.contactEmail?.trim().toLowerCase() === auth.email.toLowerCase()
  );
  return NextResponse.json({ bookings: ownBookings });
}
