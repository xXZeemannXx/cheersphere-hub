import { NextRequest, NextResponse } from "next/server";
import {
  dbGetBookingById,
  dbGetPopUpEvent,
  dbListBookings,
  dbListCoaches,
} from "@/lib/supabaseDb";
import { getPopUpEventDates } from "@/lib/availability";
import { verifyRequestUser } from "@/lib/serverAuth";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const coachIdParam = searchParams.get("coachId");
  const eventIdParam = searchParams.get("eventId")?.trim() || "";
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
  const allCoaches = await dbListCoaches();
  const matchedCoach = allCoaches.find(
    (c) =>
      c.id === auth.linkedCoachId ||
      c.email.trim().toLowerCase() === auth.email.toLowerCase()
  );

  // 2b. Pop-Up Clinic / Event Roster lookup (?eventId=...)
  // Allowed ONLY for Admins, the Event Host Coach, or a Participating Co-Coach on that event.
  if (eventIdParam) {
    const popupEvent = await dbGetPopUpEvent(eventIdParam);
    if (!popupEvent) {
      return NextResponse.json(
        { error: "Pop-up event not found." },
        { status: 404 }
      );
    }

    const isEventHost =
      Boolean(matchedCoach) && popupEvent.hostCoachId === matchedCoach!.id;
    const isParticipatingCoach =
      Boolean(matchedCoach) &&
      popupEvent.coaches.some((c) => c.coachId === matchedCoach!.id);

    if (!auth.isAdmin && !isEventHost && !isParticipatingCoach) {
      return NextResponse.json(
        { error: "Not authorized to view this clinic roster." },
        { status: 403 }
      );
    }

    const eventDates = new Set(getPopUpEventDates(popupEvent));
    const eventCoachIds = new Set(popupEvent.coaches.map((c) => c.coachId));
    const eventLocName = popupEvent.locationName.trim().toLowerCase();

    const matchedBookings = allBookings
      .filter((b) => {
        if (b.eventId) {
          return b.eventId === popupEvent.id;
        }
        // Fallback match ONLY for legacy clinic bookings created before eventId was persisted
        const dateMatches = eventDates.has(b.date);
        const coachMatches = eventCoachIds.has(b.coachId);
        const locMatches =
          b.locationId === popupEvent.locationId ||
          b.locationName.trim().toLowerCase() === eventLocName;
        return dateMatches && coachMatches && locMatches;
      })
      .sort((a, b) => {
        const dCmp = a.date.localeCompare(b.date);
        if (dCmp !== 0) return dCmp;
        return a.startTime.localeCompare(b.startTime);
      })
      .map((b) => {
        // Admins, the Event Host, and the assigned Coach see full contact details.
        // Co-coaches viewing another coach's athlete on the same clinic see roster details without parent email/phone.
        const canSeeContact =
          auth.isAdmin ||
          isEventHost ||
          (matchedCoach && b.coachId === matchedCoach.id);
        if (canSeeContact) return b;
        return {
          ...b,
          contactEmail: "",
          contactPhone: "",
        };
      });

    return NextResponse.json({ bookings: matchedBookings });
  }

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
