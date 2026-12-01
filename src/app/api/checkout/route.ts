import { NextRequest, NextResponse } from "next/server";
import {
  dbCreateBooking,
  dbGetCoachById,
  dbGetLocationById,
  dbGetServiceById,
  dbListBookings,
} from "@/lib/supabaseDb";
import { addMinutes, getAvailableSlots } from "@/lib/availability";
import { fetchExternalBusyBlocks } from "@/lib/icsBusy";
import { sendBookingEmails } from "@/lib/email";
import { Booking } from "@/lib/types";

interface ReservationPayload {
  serviceId: string;
  optionId: string;
  locationId: string;
  date: string;
  startTime: string;
  athleteName: string;
  athleteAge: number;
  athleteLevel: string;
  parentName?: string;
  contactEmail: string;
  contactPhone: string;
  notes?: string;
  guardianAttested: boolean;
  waiverAcknowledged: boolean;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ReservationPayload;

    const service = await dbGetServiceById(body.serviceId);
    if (!service) {
      return NextResponse.json({ error: "Service not found" }, { status: 404 });
    }

    const option = service.options.find((o) => o.id === body.optionId);
    if (!option) {
      return NextResponse.json(
        { error: "Selected duration option not found" },
        { status: 400 }
      );
    }

    const coach = await dbGetCoachById(service.coachId);
    const location = await dbGetLocationById(body.locationId);
    if (!coach || !location) {
      return NextResponse.json(
        { error: "Coach or gym location not found" },
        { status: 400 }
      );
    }

    if (
      !body.date ||
      !body.startTime ||
      !body.athleteName?.trim() ||
      !body.contactEmail?.trim() ||
      !body.contactPhone?.trim()
    ) {
      return NextResponse.json(
        { error: "Please complete all required athlete and contact fields." },
        { status: 400 }
      );
    }

    if (!body.waiverAcknowledged) {
      return NextResponse.json(
        { error: "Please acknowledge the gym waiver and cancellation policy." },
        { status: 400 }
      );
    }

    if (Number(body.athleteAge) < 18 && !body.guardianAttested) {
      return NextResponse.json(
        {
          error:
            "A parent or legal guardian must confirm consent for athletes under 18.",
        },
        { status: 400 }
      );
    }

    const [existingBookings, externalBusyBlocks] = await Promise.all([
      dbListBookings(),
      fetchExternalBusyBlocks(coach.externalCalendarIcsUrl),
    ]);
    const slots = getAvailableSlots({
      coach,
      locationId: location.id,
      date: body.date,
      durationMinutes: option.durationMinutes,
      existingBookings,
      externalBusyBlocks,
    });
    const matchedSlot = slots.find(
      (s) => s.startTime === body.startTime && s.available
    );
    if (!matchedSlot) {
      return NextResponse.json(
        {
          error:
            "That time slot was just taken or is no longer available. Please pick another time.",
        },
        { status: 409 }
      );
    }

    const bookingId = `bk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const confirmationCode = `CS-${Math.floor(1000 + Math.random() * 9000)}`;
    const endTime = addMinutes(body.startTime, option.durationMinutes);

    const normalizedEmail = body.contactEmail.trim().toLowerCase();
    const priorUnpaidFlags = existingBookings.filter(
      (b) =>
        b.coachId === coach.id &&
        b.contactEmail.trim().toLowerCase() === normalizedEmail &&
        Boolean(b.nonPaymentFlagged)
    ).length;

    const confirmedBooking: Booking = {
      id: bookingId,
      confirmationCode,
      serviceId: service.id,
      serviceTitle: service.title,
      optionId: option.id,
      durationMinutes: option.durationMinutes,
      priceCents: option.priceCents,
      coachId: coach.id,
      coachName: coach.name,
      coachPaymentMethods: coach.paymentMethods,
      coachPaymentInstructions: coach.paymentInstructions,
      locationId: location.id,
      locationName: location.name,
      locationAddress: location.address,
      date: body.date,
      startTime: body.startTime,
      endTime,
      athleteName: body.athleteName.trim(),
      athleteAge: Number(body.athleteAge),
      athleteLevel: body.athleteLevel || "All Levels",
      parentName: body.parentName?.trim() || undefined,
      contactEmail: body.contactEmail.trim(),
      contactPhone: body.contactPhone.trim(),
      notes: body.notes?.trim() || undefined,
      guardianAttested: Boolean(body.guardianAttested),
      waiverAcknowledged: Boolean(body.waiverAcknowledged),
      status: "confirmed",
      paymentStatus: "pay_at_lesson",
      priorUnpaidFlags,
      createdAt: new Date().toISOString(),
    };

    confirmedBooking.emailNotificationPreview = await sendBookingEmails(
      confirmedBooking,
      coach
    );

    await dbCreateBooking(confirmedBooking);

    return NextResponse.json({
      bookingId: confirmedBooking.id,
      booking: confirmedBooking,
      redirectUrl: `/booking/${confirmedBooking.id}`,
    });
  } catch (err) {
    console.error("Reservation error:", err);
    return NextResponse.json(
      { error: "Unable to confirm reservation. Please try again." },
      { status: 500 }
    );
  }
}
