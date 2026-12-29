import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import {
  dbAddLocation,
  dbDeletePopUpEvent,
  dbGetCoachById,
  dbGetLocationById,
  dbGetPopUpEvent,
  dbListCoaches,
  dbListLocations,
  dbListPopUpEvents,
  dbUpsertPopUpEvent,
} from "@/lib/supabaseDb";
import { geocodeLocation } from "@/lib/importer";
import {
  GymLocation,
  PopUpCoachCustomOffer,
  PopUpCoachSlot,
  PopUpEvent,
  PopUpEventFormat,
  PopUpTimeBlock,
  SkillCategory,
} from "@/lib/types";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 42);
}

function sanitizeEventForCaller(
  event: PopUpEvent,
  auth: Awaited<ReturnType<typeof verifyRequestUser>>,
  matchedCoachId: string | null
): PopUpEvent {
  const canSeeInvite =
    auth.ok &&
    (auth.isAdmin ||
      (matchedCoachId && event.hostCoachId === matchedCoachId));
  if (canSeeInvite) return event;
  return { ...event, inviteCode: "" };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const slug = searchParams.get("slug") || searchParams.get("id");
  const coachId = searchParams.get("coachId");

  const hasAuthHeader = Boolean(request.headers.get("authorization"));
  const auth = hasAuthHeader
    ? await verifyRequestUser(request)
    : ({ ok: false, status: 401, error: "" } as const);

  let matchedCoachId: string | null = auth.ok ? auth.linkedCoachId : null;
  if (auth.ok && !matchedCoachId) {
    const allCoaches = await dbListCoaches();
    matchedCoachId =
      allCoaches.find(
        (c) => c.email.trim().toLowerCase() === auth.email.toLowerCase()
      )?.id || null;
  }

  if (slug) {
    const event = await dbGetPopUpEvent(slug);
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }
    return NextResponse.json({
      event: sanitizeEventForCaller(event, auth, matchedCoachId),
    });
  }

  let events = await dbListPopUpEvents();
  if (coachId) {
    events = events.filter(
      (e) =>
        e.hostCoachId === coachId ||
        e.coaches.some((c) => c.coachId === coachId)
    );
  }
  return NextResponse.json({
    events: events.map((e) => sanitizeEventForCaller(e, auth, matchedCoachId)),
  });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyRequestUser(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!auth.isAdmin && auth.role !== "coach") {
      return NextResponse.json(
        { error: "Only Coaches or Admins can host Pop-Up Clinics." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as {
      title?: string;
      format?: PopUpEventFormat;
      maxAthletesPerSlot?: number;
      slotDurationMinutes?: number;
      slotIntervalMinutes?: number;
      priceCents?: number;
      excludedCategories?: SkillCategory[];
      date?: string; // YYYY-MM-DD
      dates?: string[]; // Optional multi-day YYYY-MM-DD list
      overrideWeeklyAvailability?: boolean;
      respectExternalCalendar?: boolean;
      locationId?: string;
      customGymName?: string;
      customStreetAddress?: string;
      customCity?: string;
      customState?: string;
      customZip?: string;
      description?: string;
      waiverUrl?: string;
      waiverNote?: string;
      hostCoachId?: string;
      coachIds?: string[];
      defaultStartTime?: string;
      defaultEndTime?: string;
      timeBlocks?: PopUpTimeBlock[];
    };

    const rawDates = Array.isArray(body.dates) && body.dates.length > 0
      ? body.dates
      : body.date
      ? [body.date]
      : [];
    const normalizedDates = Array.from(
      new Set(rawDates.map((d) => d.trim()).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
    ).sort();

    if (!body.title?.trim() || normalizedDates.length === 0) {
      return NextResponse.json(
        { error: "Event title and at least one valid date are required." },
        { status: 400 }
      );
    }
    const primaryDate = normalizedDates[0];

    // Resolve host coach ID
    const allCoaches = await dbListCoaches();
    let hostCoachId = body.hostCoachId || "";
    if (!auth.isAdmin) {
      const matched = allCoaches.find(
        (c) => c.email.trim().toLowerCase() === auth.email.toLowerCase()
      );
      hostCoachId = matched?.id || auth.linkedCoachId || "";
    } else if (!hostCoachId) {
      hostCoachId = auth.linkedCoachId || allCoaches[0]?.id || "";
    }
    if (!hostCoachId) {
      return NextResponse.json(
        { error: "Please complete your Coach profile before hosting a clinic." },
        { status: 400 }
      );
    }

    // Resolve or create gym location
    let resolvedLoc: GymLocation | undefined;
    if (body.locationId && body.locationId !== "__custom__") {
      resolvedLoc = await dbGetLocationById(body.locationId);
    }
    if (!resolvedLoc) {
      if (!body.customGymName?.trim() || !body.customCity?.trim()) {
        return NextResponse.json(
          { error: "Please select a gym or enter the clinic gym name & city." },
          { status: 400 }
        );
      }
      const st = (body.customState?.trim() || "US").toUpperCase();
      const city = body.customCity.trim();
      const street = body.customStreetAddress?.trim() || `${city}, ${st}`;
      const zip = body.customZip?.trim() || "";

      // Server-side duplicate protection: reuse existing gym if same normalized name+city or street+city
      const existingLocs = await dbListLocations();
      const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
      const streetPref = (s: string) =>
        s
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, " ")
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .join(" ");
      const inNameNorm = norm(body.customGymName);
      const inCityNorm = norm(city);
      const inStreetPref = streetPref(street);

      const matchedExisting = existingLocs.find((loc) => {
        const sameCity = norm(loc.city) === inCityNorm;
        const sameName = norm(loc.name) === inNameNorm;
        const sameStreet =
          inStreetPref.length >= 4 &&
          /^\d+/.test(inStreetPref) &&
          streetPref(loc.address) === inStreetPref;
        return (sameCity && sameName) || (sameCity && sameStreet);
      });

      if (matchedExisting) {
        resolvedLoc = matchedExisting;
      } else {
        const fullAddress = street.includes(city)
          ? street
          : `${street}, ${city}, ${st}${zip ? ` ${zip}` : ""}`;
        const coords = await geocodeLocation(city, st);
        const locSlug = `custom-${slugify(body.customGymName)}-${Date.now()
          .toString(36)
          .slice(-4)}`;
        resolvedLoc = await dbAddLocation({
          id: locSlug,
          slug: locSlug,
          name: body.customGymName.trim(),
          shortName: `${body.customGymName.trim()} (${city})`,
          address: fullAddress,
          city,
          state: st,
          zip,
          county: `${city}, ${st}`,
          lat: coords.lat,
          lng: coords.lng,
          description: `Pop-up clinic host facility in ${city}, ${st}.`,
          amenities: ["Pop-Up Clinic Facility"],
          waiverNote:
            body.waiverNote?.trim() ||
            "A facility waiver is required to participate. Please arrive 10 minutes early for check-in.",
          waiverUrl: body.waiverUrl?.trim() || undefined,
          googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            fullAddress
          )}`,
          coachIds: [hostCoachId],
        });
      }
    }

    const cleanBlocks: PopUpTimeBlock[] = Array.isArray(body.timeBlocks)
      ? body.timeBlocks.filter(
          (b) => b?.startTime && b?.endTime && b.endTime > b.startTime
        )
      : [];
    const startTime = cleanBlocks[0]?.startTime || body.defaultStartTime || "10:00";
    const endTime = cleanBlocks[0]?.endTime || body.defaultEndTime || "16:00";

    const uniqueCoachIds = Array.from(
      new Set([hostCoachId, ...(body.coachIds || [])])
    ).filter((id) => allCoaches.some((c) => c.id === id));

    const coachSlots: PopUpCoachSlot[] = uniqueCoachIds.map((cid) => ({
      coachId: cid,
      startTime,
      endTime,
      timeBlocks: cleanBlocks.length > 0 ? cleanBlocks : [{ startTime, endTime }],
      active: true,
    }));

    const id = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const slug = `${slugify(body.title)}-${primaryDate.slice(5)}-${Math.random()
      .toString(36)
      .slice(2, 5)}`;
    const inviteCode = Math.random().toString(36).slice(2, 10);

    const format: PopUpEventFormat =
      body.format === "small_group_slots" || body.format === "general_admission"
        ? body.format
        : "private_slots";
    const maxAthletesPerSlot =
      format === "private_slots"
        ? 1
        : Math.max(
            1,
            Math.min(
              500,
              Math.round(
                Number(body.maxAthletesPerSlot) ||
                  (format === "general_admission" ? 30 : 4)
              )
            )
          );
    const slotDurationMinutes =
      format === "small_group_slots"
        ? Math.max(15, Math.min(240, Math.round(Number(body.slotDurationMinutes) || 60)))
        : undefined;
    const priceCents =
      format !== "private_slots" && Number(body.priceCents) > 0
        ? Math.round(Number(body.priceCents))
        : undefined;

    const slotIntervalMinutes =
      format !== "general_admission"
        ? [30, 45].includes(Number(body.slotIntervalMinutes))
          ? Number(body.slotIntervalMinutes)
          : -1
        : undefined;

    const newEvent: PopUpEvent = {
      id,
      slug,
      title: body.title.trim(),
      format,
      maxAthletesPerSlot,
      slotDurationMinutes,
      slotIntervalMinutes,
      priceCents,
      excludedCategories:
        Array.isArray(body.excludedCategories) && body.excludedCategories.length > 0
          ? body.excludedCategories
          : undefined,
      date: primaryDate,
      dates: normalizedDates,
      overrideWeeklyAvailability: body.overrideWeeklyAvailability !== false,
      respectExternalCalendar:
        body.respectExternalCalendar === true ? true : undefined,
      locationId: resolvedLoc.id,
      locationName: resolvedLoc.name,
      locationAddress: resolvedLoc.address,
      city: resolvedLoc.city,
      state: resolvedLoc.state,
      description: body.description?.trim() || undefined,
      waiverNote:
        body.waiverNote?.trim() ||
        resolvedLoc.waiverNote ||
        "A gym facility waiver is required to participate in this clinic.",
      waiverUrl: body.waiverUrl?.trim() || resolvedLoc.waiverUrl || undefined,
      hostCoachId,
      inviteCode,
      coaches: coachSlots,
      createdAt: new Date().toISOString(),
    };

    await dbUpsertPopUpEvent(newEvent);
    return NextResponse.json({ event: newEvent }, { status: 201 });
  } catch (err) {
    console.error("Create PopUpEvent error:", err);
    return NextResponse.json(
      { error: "Unable to create pop-up clinic." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await verifyRequestUser(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = (await request.json()) as {
      id?: string;
      action?: "update_my_slot" | "update_event" | "join_invite" | "add_coach" | "remove_coach";
      inviteCode?: string;
      coachId?: string;
      startTime?: string;
      endTime?: string;
      timeBlocks?: PopUpTimeBlock[];
      dayWindows?: Record<string, PopUpTimeBlock>;
      dayBlocks?: Record<string, PopUpTimeBlock[]>;
      customOffers?: PopUpCoachCustomOffer[];
      active?: boolean;
      serviceIds?: string[];
      title?: string;
      date?: string;
      dates?: string[];
      overrideWeeklyAvailability?: boolean;
      respectExternalCalendar?: boolean;
      excludedCategories?: SkillCategory[];
      slotIntervalMinutes?: number;
      description?: string;
      waiverUrl?: string;
      waiverNote?: string;
      applyTimeBlocksToAllCoaches?: PopUpTimeBlock[];
    };

    if (!body.id) {
      return NextResponse.json(
        { error: "Event id is required." },
        { status: 400 }
      );
    }

    const existing = await dbGetPopUpEvent(body.id);
    if (!existing) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    const allCoaches = await dbListCoaches();
    const myCoach = allCoaches.find(
      (c) =>
        c.email.trim().toLowerCase() === auth.email.toLowerCase() ||
        c.id === auth.linkedCoachId
    );
    const isHostOrAdmin =
      auth.isAdmin || (myCoach && existing.hostCoachId === myCoach.id);

    // 1. Join via Co-Coach Invite Link (any signed-in coach with valid inviteCode)
    if (body.action === "join_invite") {
      if (!myCoach) {
        return NextResponse.json(
          { error: "Please complete your Coach profile first to join this clinic." },
          { status: 400 }
        );
      }
      if (!body.inviteCode || body.inviteCode !== existing.inviteCode) {
        return NextResponse.json(
          { error: "Invalid clinic invite link." },
          { status: 403 }
        );
      }
      if (!existing.coaches.some((c) => c.coachId === myCoach.id)) {
        const refSlot = existing.coaches[0];
        existing.coaches.push({
          coachId: myCoach.id,
          startTime: body.startTime || refSlot?.startTime || "10:00",
          endTime: body.endTime || refSlot?.endTime || "16:00",
          active: true,
        });
        await dbUpsertPopUpEvent(existing);
      }
      return NextResponse.json({ event: existing });
    }

    // 2. Co-Coach updating ONLY their own hours / active status / offered lessons
    if (body.action === "update_my_slot") {
      const targetCoachId =
        auth.isAdmin && body.coachId ? body.coachId : myCoach?.id;
      if (!targetCoachId) {
        return NextResponse.json(
          { error: "No linked coach profile found." },
          { status: 403 }
        );
      }
      const slotIdx = existing.coaches.findIndex(
        (c) => c.coachId === targetCoachId
      );
      if (slotIdx === -1) {
        return NextResponse.json(
          { error: "You are not listed on this pop-up clinic." },
          { status: 403 }
        );
      }
      const prev = existing.coaches[slotIdx];
      const nextBlocks = Array.isArray(body.timeBlocks)
        ? body.timeBlocks.filter(
            (b) => b?.startTime && b?.endTime && b.endTime > b.startTime
          )
        : prev.timeBlocks;
      existing.coaches[slotIdx] = {
        ...prev,
        startTime: nextBlocks?.[0]?.startTime || body.startTime || prev.startTime,
        endTime: nextBlocks?.[0]?.endTime || body.endTime || prev.endTime,
        timeBlocks: nextBlocks,
        dayWindows:
          body.dayWindows && typeof body.dayWindows === "object"
            ? body.dayWindows
            : prev.dayWindows,
        dayBlocks:
          body.dayBlocks && typeof body.dayBlocks === "object"
            ? body.dayBlocks
            : prev.dayBlocks,
        slotIntervalMinutes:
          body.slotIntervalMinutes === 0
            ? undefined
            : Number(body.slotIntervalMinutes) === -1 ||
              Number(body.slotIntervalMinutes) === 60
            ? -1
            : [30, 45].includes(Number(body.slotIntervalMinutes))
            ? Number(body.slotIntervalMinutes)
            : prev.slotIntervalMinutes,
        customOffers: Array.isArray(body.customOffers)
          ? body.customOffers.filter(
              (o) => o?.id && o?.title?.trim() && o.durationMinutes > 0 && o.priceCents > 0
            )
          : prev.customOffers,
        active: typeof body.active === "boolean" ? body.active : prev.active,
        serviceIds: Array.isArray(body.serviceIds)
          ? body.serviceIds
          : prev.serviceIds,
      };
      await dbUpsertPopUpEvent(existing);
      return NextResponse.json({ event: existing });
    }

    // 3. Host or Admin actions: add/remove coach or update event details
    if (!isHostOrAdmin) {
      return NextResponse.json(
        { error: "Only the Event Host or Admin can edit event details." },
        { status: 403 }
      );
    }

    if (body.action === "add_coach" && body.coachId) {
      const target = await dbGetCoachById(body.coachId);
      if (!target) {
        return NextResponse.json({ error: "Coach not found" }, { status: 404 });
      }
      if (!existing.coaches.some((c) => c.coachId === target.id)) {
        const refSlot = existing.coaches[0];
        existing.coaches.push({
          coachId: target.id,
          startTime: body.startTime || refSlot?.startTime || "10:00",
          endTime: body.endTime || refSlot?.endTime || "16:00",
          active: true,
        });
      }
    } else if (body.action === "remove_coach" && body.coachId) {
      existing.coaches = existing.coaches.filter(
        (c) => c.coachId !== body.coachId
      );
    } else {
      if (body.title?.trim()) existing.title = body.title.trim();
      if (body.date?.trim()) {
        const nextPrimaryDate = body.date.trim();
        const prevDates = Array.isArray(existing.dates) ? existing.dates : [];
        existing.date = nextPrimaryDate;
        if (!Array.isArray(body.dates)) {
          if (prevDates.length > 1) {
            // Preserve multi-day dates when editing title/details without explicitly replacing the dates array
            existing.dates = Array.from(
              new Set([nextPrimaryDate, ...prevDates.slice(1)])
            ).sort();
          } else {
            existing.dates = [nextPrimaryDate];
          }
        }
      }
      if (Array.isArray(body.dates) && body.dates.length > 0) {
        const cleanDates = Array.from(
          new Set(body.dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
        ).sort();
        if (cleanDates.length > 0) {
          existing.dates = cleanDates;
          existing.date = cleanDates[0];
        }
      }
      if (typeof body.description === "string") {
        existing.description = body.description.trim() || undefined;
      }
      if (typeof body.waiverUrl === "string") {
        existing.waiverUrl = body.waiverUrl.trim() || undefined;
      }
      if (typeof body.waiverNote === "string") {
        existing.waiverNote = body.waiverNote.trim() || undefined;
      }
      if (Array.isArray(body.applyTimeBlocksToAllCoaches)) {
        const cleanBlocks = body.applyTimeBlocksToAllCoaches.filter(
          (b) => b?.startTime && b?.endTime && b.endTime > b.startTime
        );
        if (cleanBlocks.length > 0) {
          existing.coaches = existing.coaches.map((c) => ({
            ...c,
            startTime: cleanBlocks[0].startTime,
            endTime: cleanBlocks[0].endTime,
            timeBlocks: cleanBlocks,
          }));
        }
      }
      if (Array.isArray(body.excludedCategories)) {
        existing.excludedCategories =
          body.excludedCategories.length > 0
            ? body.excludedCategories
            : undefined;
      }
      if ([-1, 30, 45, 60].includes(Number(body.slotIntervalMinutes))) {
        const nextInterval = Number(body.slotIntervalMinutes);
        existing.slotIntervalMinutes = nextInterval === 60 ? -1 : nextInterval;
      }
      if (typeof body.respectExternalCalendar === "boolean") {
        existing.respectExternalCalendar = body.respectExternalCalendar
          ? true
          : undefined;
      }
    }

    await dbUpsertPopUpEvent(existing);
    return NextResponse.json({ event: existing });
  } catch (err) {
    console.error("Update PopUpEvent error:", err);
    return NextResponse.json(
      { error: "Unable to update pop-up clinic." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await verifyRequestUser(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }
  const existing = await dbGetPopUpEvent(id);
  if (!existing) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }
  const allCoaches = await dbListCoaches();
  const myCoach = allCoaches.find(
    (c) =>
      c.email.trim().toLowerCase() === auth.email.toLowerCase() ||
      c.id === auth.linkedCoachId
  );
  if (!auth.isAdmin && existing.hostCoachId !== myCoach?.id) {
    return NextResponse.json(
      { error: "Only the Event Host or Admin can delete this clinic." },
      { status: 403 }
    );
  }
  await dbDeletePopUpEvent(id);
  return NextResponse.json({ deleted: true });
}
