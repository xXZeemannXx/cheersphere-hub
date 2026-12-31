import { NextRequest, NextResponse } from "next/server";
import {
  dbCreateBooking,
  dbGetCoachById,
  dbGetLocationById,
  dbGetPopUpEvent,
  dbGetServiceById,
  dbListBookings,
  dbListPopUpEvents,
} from "@/lib/supabaseDb";
import { isStripeConfigured } from "@/lib/stripe";
import {
  addMinutes,
  getAvailableSlots,
  getCoachPopUpOverrideDates,
  getPopUpCoachWindowForDate,
  getPopUpCoachWindowsForDate,
  getPopUpEventDates,
  resolvePopUpSlotStepMinutes,
} from "@/lib/availability";
import { fetchExternalBusyBlocks } from "@/lib/icsBusy";
import { sendBookingEmails } from "@/lib/email";
import { sendBookingPushNotifications } from "@/lib/push";
import { Booking } from "@/lib/types";

interface ReservationPayload {
  serviceId: string;
  optionId: string;
  coachId?: string;
  locationId: string;
  date: string;
  startTime: string;
  repeatWeeks?: number;
  eventId?: string;
  athleteName: string;
  athleteAge: number;
  athleteLevel: string;
  parentName?: string;
  contactEmail: string;
  contactPhone: string;
  notes?: string;
  guardianAttested: boolean;
  waiverAcknowledged: boolean;
  acceptedCancellationPolicy?: boolean;
  acceptedCancellationPolicyAt?: string;
  creditIdToUse?: string;
  paymentChoice?: "online" | "in_person";
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ReservationPayload;

    const popupEvent = body.eventId
      ? await dbGetPopUpEvent(body.eventId)
      : undefined;
    const popupFormat = popupEvent?.format || "private_slots";

    // Support direct Pop-Up Event registration for General Admission & Small-Group Class Slots
    let service = await dbGetServiceById(body.serviceId);
    let option = service?.options.find((o) => o.id === body.optionId);
    let resolvedCoachId = service?.coachId || body.coachId || popupEvent?.hostCoachId || "";

    // Support clinic-only custom lesson offers per coach (e.g., Antonella's 30-min $40 Flyer Stretch)
    if (popupEvent && !service && body.serviceId?.startsWith("popup_offer_")) {
      for (const slot of popupEvent.coaches) {
        const matchedOffer = slot.customOffers?.find(
          (o) => o.id === body.serviceId
        );
        if (matchedOffer) {
          resolvedCoachId = slot.coachId;
          service = {
            id: matchedOffer.id,
            slug: matchedOffer.id,
            title: matchedOffer.title,
            category: "Flyer Training",
            coachId: slot.coachId,
            locationIds: [popupEvent.locationId],
            shortDescription: `${matchedOffer.title} at ${popupEvent.title}`,
            description: `${matchedOffer.title} at ${popupEvent.title}`,
            highlights: ["No Booking Fees", "Pay Coach Directly"],
            level: "All Levels",
            ageRange: "All Ages",
            options: [
              {
                id: `${matchedOffer.id}_opt`,
                label: `${matchedOffer.durationMinutes} min`,
                durationMinutes: matchedOffer.durationMinutes,
                priceCents: matchedOffer.priceCents,
              },
            ],
          };
          option = service.options[0];
          break;
        }
      }
    }

    if (popupEvent && (popupFormat === "general_admission" || popupFormat === "small_group_slots")) {
      const targetCoachId = body.coachId || service?.coachId || popupEvent.hostCoachId;
      resolvedCoachId = targetCoachId;
      const defaultDuration =
        popupFormat === "small_group_slots"
          ? popupEvent.slotDurationMinutes || 60
          : 180;
      const defaultPrice =
        popupEvent.priceCents ||
        (popupFormat === "general_admission" ? 7500 : 4500);
      if (!service) {
        service = {
          id: `popup_${popupEvent.id}`,
          slug: `popup-${popupEvent.slug}`,
          title:
            popupFormat === "general_admission"
              ? `${popupEvent.title} (General Admission)`
              : `${popupEvent.title} (Small-Group Class)`,
          category: "Tumbling",
          coachId: targetCoachId,
          locationIds: [popupEvent.locationId],
          shortDescription: popupEvent.description || popupEvent.title,
          description: popupEvent.description || popupEvent.title,
          highlights: ["No Booking Fees", "Pay Coach Directly"],
          level: "All Levels",
          ageRange: "All Ages",
          options: [
            {
              id: `popup_opt_${popupEvent.id}`,
              label:
                popupFormat === "general_admission"
                  ? "General Admission"
                  : `${defaultDuration} min Small-Group`,
              durationMinutes: defaultDuration,
              priceCents: defaultPrice,
            },
          ],
        };
      }
      if (!option) {
        option = {
          id: `popup_opt_${popupEvent.id}`,
          label:
            popupFormat === "general_admission"
              ? "General Admission"
              : `${defaultDuration} min Small-Group`,
          durationMinutes: defaultDuration,
          priceCents: defaultPrice,
        };
      } else if (popupEvent.priceCents) {
        option = {
          ...option,
          durationMinutes:
            popupFormat === "small_group_slots"
              ? popupEvent.slotDurationMinutes || option.durationMinutes
              : option.durationMinutes,
          priceCents: popupEvent.priceCents,
        };
      }
    }

    if (!service) {
      return NextResponse.json({ error: "Service not found" }, { status: 404 });
    }

    if (!option) {
      return NextResponse.json(
        { error: "Selected duration option not found" },
        { status: 400 }
      );
    }

    const coach = await dbGetCoachById(resolvedCoachId || service.coachId);
    const location = await dbGetLocationById(
      popupEvent?.locationId || body.locationId
    );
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

    if (!body.acceptedCancellationPolicy) {
      return NextResponse.json(
        {
          error:
            "Please accept the cancellation policy before confirming your booking.",
        },
        { status: 400 }
      );
    }

    const acceptedPolicyTimestamp =
      body.acceptedCancellationPolicyAt &&
      !Number.isNaN(Date.parse(body.acceptedCancellationPolicyAt))
        ? new Date(body.acceptedCancellationPolicyAt).toISOString()
        : new Date().toISOString();

    if (Number(body.athleteAge) < 18 && !body.guardianAttested) {
      return NextResponse.json(
        {
          error:
            "A parent or legal guardian must confirm consent for athletes under 18.",
        },
        { status: 400 }
      );
    }

    const requestedWeeks = Math.min(
      8,
      Math.max(1, Math.round(Number(body.repeatWeeks) || 1))
    );

    const [existingBookings, externalBusyBlocks, allPopUpEvents] =
      await Promise.all([
        dbListBookings(),
        fetchExternalBusyBlocks(coach.externalCalendarIcsUrl),
        popupEvent ? Promise.resolve([]) : dbListPopUpEvents(),
      ]);

    const popupCoachSlot = popupEvent?.coaches.find(
      (c) => c.coachId === coach.id && c.active
    );
    const popupDates = popupEvent ? getPopUpEventDates(popupEvent) : [];
    const popupBookingDate =
      popupEvent && popupDates.includes(body.date)
        ? body.date
        : popupEvent
        ? popupDates[0] || popupEvent.date
        : body.date;
    const effectiveWeeks = popupEvent ? 1 : requestedWeeks;
    const popUpBlockedDates = popupEvent
      ? []
      : getCoachPopUpOverrideDates(coach.id, allPopUpEvents);

    const candidateDates = Array.from({ length: effectiveWeeks }, (_, i) =>
      addDaysIso(popupBookingDate, i * 7)
    );

    const openDates: string[] = [];
    const skippedDates: string[] = [];
    let resolvedStartTime = body.startTime;
    let resolvedEndTime = addMinutes(body.startTime, option.durationMinutes);

    if (popupEvent && popupFormat === "general_admission") {
      const hostSlot =
        popupCoachSlot || popupEvent.coaches[0] || { startTime: "10:00", endTime: "13:00" };
      const win = getPopUpCoachWindowForDate(hostSlot, popupBookingDate);
      resolvedStartTime = win.startTime;
      resolvedEndTime = win.endTime;

      // Reject expired clinics (past date in America/New_York)
      const nowEtDate = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      if (popupBookingDate < nowEtDate) {
        return NextResponse.json(
          { error: "This clinic date has already passed and is no longer open for registration." },
          { status: 400 }
        );
      }

      // Derive true clinic duration from the actual window instead of hardcoded 180 min
      const [sh, sm] = win.startTime.split(":").map(Number);
      const [eh, em] = win.endTime.split(":").map(Number);
      const computedDuration = (eh * 60 + em) - (sh * 60 + sm);
      if (computedDuration > 0) {
        option = { ...option, durationMinutes: computedDuration };
      }

      const totalCapacity = Math.max(1, popupEvent.maxAthletesPerSlot || 30);
      const gaServiceId = `popup_${popupEvent.id}`;
      const bookedCount = existingBookings.filter(
        (b) =>
          b.status !== "cancelled" &&
          b.date === popupBookingDate &&
          b.serviceId === gaServiceId
      ).length;
      if (bookedCount >= totalCapacity) {
        return NextResponse.json(
          { error: "This clinic is full — all general admission spots are taken." },
          { status: 409 }
        );
      }
      openDates.push(popupBookingDate);
    } else {
      const slotCapacity =
        popupEvent && popupFormat === "small_group_slots"
          ? Math.max(1, popupEvent.maxAthletesPerSlot || 4)
          : 1;

      for (let i = 0; i < candidateDates.length; i++) {
        const targetDate = candidateDates[i];
        const slots = getAvailableSlots({
          coach,
          locationId: location.id,
          date: targetDate,
          durationMinutes: option.durationMinutes,
          existingBookings,
          externalBusyBlocks:
            popupEvent && !popupEvent.respectExternalCalendar
              ? []
              : externalBusyBlocks,
          popUpBlockedDates,
          slotCapacity,
          slotStepMinutes: popupEvent
            ? resolvePopUpSlotStepMinutes(
                popupCoachSlot?.slotIntervalMinutes,
                popupEvent.slotIntervalMinutes,
                option.durationMinutes
              )
            : undefined,
          overrideWindows: popupCoachSlot
            ? getPopUpCoachWindowsForDate(popupCoachSlot, targetDate)
            : undefined,
        });
        const matchedSlot = slots.find(
          (s) => s.startTime === body.startTime && s.available
        );
        if (matchedSlot) {
          openDates.push(targetDate);
        } else if (i === 0) {
          return NextResponse.json(
            {
              error:
                "That time slot was just filled or is no longer available. Please pick another time.",
            },
            { status: 409 }
          );
        } else {
          skippedDates.push(targetDate);
        }
      }
    }

    const endTime = resolvedEndTime;
    const normalizedEmail = body.contactEmail.trim().toLowerCase();
    const priorUnpaidFlags = existingBookings.filter(
      (b) =>
        b.coachId === coach.id &&
        b.contactEmail.trim().toLowerCase() === normalizedEmail &&
        Boolean(b.nonPaymentFlagged)
    ).length;

    const isSeries = openDates.length > 1;
    const seriesSummaryNote = isSeries
      ? `Weekly Series (${openDates.length} sessions: ${openDates.join(", ")})${
          skippedDates.length > 0
            ? ` · Skipped unavailable: ${skippedDates.join(", ")}`
            : ""
        }`
      : "";

    const createdBookings: Booking[] = [];
    const nowTs = Date.now();
    const seriesId = isSeries
      ? `ser_${nowTs}_${Math.random().toString(36).slice(2, 6)}`
      : undefined;
    const existingCodes = new Set(
      existingBookings.map((b) => b.confirmationCode.toUpperCase())
    );
    const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    function generateUniqueCode(): string {
      for (let attempt = 0; attempt < 20; attempt++) {
        let suffix = "";
        for (let c = 0; c < 6; c++) {
          suffix += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
        }
        const candidate = `CS-${suffix}`;
        if (!existingCodes.has(candidate)) {
          existingCodes.add(candidate);
          return candidate;
        }
      }
      return `CS-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    }

    const shouldUseStripeCheckout = Boolean(
      isStripeConfigured() &&
        coach.stripe_account_id &&
        coach.stripe_charges_enabled &&
        body.paymentChoice !== "in_person"
    );

    for (let i = 0; i < openDates.length; i++) {
      const targetDate = openDates[i];
      const bookingId = `bk_${nowTs}_${i}_${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const confirmationCode = generateUniqueCode();

      const combinedNotes = [
        body.notes?.trim() || "",
        isSeries
          ? i === 0
            ? seriesSummaryNote
            : `Weekly Series (${i + 1} of ${openDates.length})`
          : "",
      ]
        .filter(Boolean)
        .join(" · ");

      // Unified no-credits policy: new bookings do not redeem lesson credits
      const creditIdUsed: string | null = null;
      const creditAppliedCents = 0;
      const coveredInFull = false;

      const confirmedBooking: Booking = {
        id: bookingId,
        confirmationCode,
        eventId: popupEvent?.id,
        seriesId,
        seriesDates: isSeries ? openDates : undefined,
        skippedSeriesDates:
          isSeries && skippedDates.length > 0 ? skippedDates : undefined,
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
        date: targetDate,
        startTime: resolvedStartTime,
        endTime,
        athleteName: body.athleteName.trim(),
        athleteAge: Number(body.athleteAge),
        athleteLevel: body.athleteLevel || "All Levels",
        parentName: body.parentName?.trim() || undefined,
        contactEmail: body.contactEmail.trim(),
        contactPhone: body.contactPhone.trim(),
        notes: combinedNotes || undefined,
        guardianAttested: Boolean(body.guardianAttested),
        waiverAcknowledged: Boolean(body.waiverAcknowledged),
        acceptedCancellationPolicyAt: acceptedPolicyTimestamp,
        creditIdUsed,
        creditAppliedCents: creditAppliedCents > 0 ? creditAppliedCents : undefined,
        status: "confirmed",
        paymentStatus: coveredInFull ? "paid" : "pay_at_lesson",
        paidDirectly: coveredInFull ? true : undefined,
        priorUnpaidFlags,
        createdAt: new Date().toISOString(),
      };

      // Persist reservation BEFORE sending confirmation emails
      await dbCreateBooking(confirmedBooking);

      // Direct-pay bookings send confirmation immediately; online Stripe bookings send after payment succeeds in webhook
      if (i === 0 && !shouldUseStripeCheckout) {
        confirmedBooking.emailNotificationPreview = await sendBookingEmails(
          confirmedBooking,
          coach,
          location
        );
        await sendBookingPushNotifications(confirmedBooking, coach);
      }

      createdBookings.push(confirmedBooking);
    }

    const primaryBooking = createdBookings[0];

    return NextResponse.json({
      bookingId: primaryBooking.id,
      booking: primaryBooking,
      bookings: createdBookings,
      skippedDates,
      stripeOnlineEligible: shouldUseStripeCheckout,
      redirectUrl: `/booking/${primaryBooking.id}?code=${encodeURIComponent(
        primaryBooking.confirmationCode
      )}&email=${encodeURIComponent(primaryBooking.contactEmail)}`,
    });
  } catch (err) {
    console.error("Reservation error:", err);
    return NextResponse.json(
      { error: "Unable to confirm reservation. Please try again." },
      { status: 500 }
    );
  }
}
