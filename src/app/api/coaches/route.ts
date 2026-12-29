import { NextRequest, NextResponse } from "next/server";
import {
  dbCreateCoach,
  dbGetCoachById,
  dbListCoaches,
  dbUpdateCoach,
} from "@/lib/supabaseDb";
import { verifyRequestUser } from "@/lib/serverAuth";
import { verifyExternalIcsUrl } from "@/lib/icsBusy";
import { isProCoach } from "@/lib/coachTier";
import { isStripeConfigured } from "@/lib/stripe";
import { CANCELLATION_POLICY } from "@/lib/policies";
import { Coach } from "@/lib/types";

function sanitizeCoachForCaller(
  coach: Coach,
  auth: Awaited<ReturnType<typeof verifyRequestUser>>
): Coach {
  const onlineCheckoutEnabled = Boolean(
    isStripeConfigured() &&
      coach.stripe_account_id &&
      coach.stripe_charges_enabled
  );
  const canSeePrivateSecrets =
    auth.ok &&
    (auth.isAdmin ||
      auth.linkedCoachId === coach.id ||
      (coach.email &&
        coach.email.trim().toLowerCase() === auth.email.toLowerCase()));
  if (canSeePrivateSecrets) return { ...coach, onlineCheckoutEnabled };
  const {
    externalCalendarIcsUrl: _omitIcs,
    stripe_customer_id: _omitCust,
    stripe_account_id: _omitAcct,
    stripe_charges_enabled: _omitCharges,
    stripe_payouts_enabled: _omitPayouts,
    replyToEmail: _omitReplyTo,
    notificationSettings: _omitNotif,
    plan_tier: _omitTier,
    pro_override: _omitOverride,
    ...publicCoach
  } = coach;
  void _omitIcs;
  void _omitCust;
  void _omitAcct;
  void _omitCharges;
  void _omitPayouts;
  void _omitReplyTo;
  void _omitNotif;
  void _omitTier;
  void _omitOverride;
  return { ...publicCoach, onlineCheckoutEnabled };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const hasAuthHeader = Boolean(request.headers.get("authorization"));
  const auth = hasAuthHeader
    ? await verifyRequestUser(request)
    : ({ ok: false, status: 401, error: "" } as const);

  if (id) {
    const coach = await dbGetCoachById(id);
    if (!coach) {
      return NextResponse.json({ error: "Coach not found" }, { status: 404 });
    }
    return NextResponse.json({ coach: sanitizeCoachForCaller(coach, auth) });
  }
  const coaches = await dbListCoaches();
  return NextResponse.json({
    coaches: coaches.map((c) => sanitizeCoachForCaller(c, auth)),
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
        { error: "Only Coach or Admin accounts can create coach profiles." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as Partial<Coach>;
    const resolvedEmail = auth.isAdmin
      ? body.email?.trim() || auth.email
      : auth.email;
    if (!body.name?.trim() || !resolvedEmail) {
      return NextResponse.json(
        { error: "Coach name and email are required" },
        { status: 400 }
      );
    }

    const existingAll = await dbListCoaches();
    const existingByEmail = existingAll.find(
      (c) => c.email.trim().toLowerCase() === resolvedEmail.toLowerCase()
    );
    if (existingByEmail) {
      const updated = await dbUpdateCoach(existingByEmail.id, {
        ...body,
        email: resolvedEmail,
      });
      return NextResponse.json({ coach: updated || existingByEmail });
    }

    const slugBase = body.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 32);
    const id = `${slugBase}-${Date.now().toString(36).slice(-4)}`;
    const initials = body.name
      .trim()
      .split(/\s+/)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("")
      .slice(0, 2);

    const newCoach: Coach = {
      id,
      slug: id,
      name: body.name.trim(),
      initials: initials || "CS",
      role: body.role?.trim() || "Independent Cheer Coach",
      city: body.city?.trim() || "United States",
      state: body.state?.trim().toUpperCase() || "US",
      yearsExperience: body.yearsExperience ?? 3,
      sinceYear: new Date().getFullYear(),
      homeGymId: body.homeGymId || "nj-premier-allstars",
      locationIds:
        body.locationIds && body.locationIds.length > 0
          ? body.locationIds
          : [body.homeGymId || "nj-premier-allstars"],
      accentGradient: "from-brand-600 to-indigo-700",
      photoUrl: body.photoUrl || undefined,
      headline:
        body.headline?.trim() || "Private Cheerleading & Skill Progression Coach",
      bio:
        body.bio?.trim() ||
        "Private cheer coach offering tailored 1-on-1 training.",
      specialties: body.specialties || ["Tumbling", "Stunting"],
      certifications: body.certifications || [],
      paymentMethods: body.paymentMethods || ["Venmo", "Zelle", "Cash at Lesson"],
      paymentInstructions:
        body.paymentInstructions?.trim() || "Pay coach directly at lesson.",
      instagram: body.instagram?.trim() || undefined,
      externalBookingUrl: body.externalBookingUrl?.trim() || undefined,
      email: resolvedEmail,
      ownerUserId: auth.userId !== "local-dev" ? auth.userId : undefined,
      rating: 0,
      reviewCount: 0,
      leadTimeHours: 12,
      cancellationPolicy: CANCELLATION_POLICY.shortSummary,
      schedule:
        body.schedule && body.schedule.length > 0
          ? body.schedule
          : [
              {
                dayOfWeek: 2,
                startHour: 16,
                endHour: 20,
                locationId: body.homeGymId || "nj-premier-allstars",
              },
              {
                dayOfWeek: 4,
                startHour: 16,
                endHour: 20,
                locationId: body.homeGymId || "nj-premier-allstars",
              },
            ],
      customServices: body.customServices || [],
      reviews: [],
    };

    const created = await dbCreateCoach(newCoach);
    return NextResponse.json({ coach: created }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Unable to create coach profile" },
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
      patch?: Partial<Coach>;
    } & Partial<Coach>;
    const { id, patch, ...flatFields } = body;
    const resolvedPatch: Partial<Coach> = patch || flatFields;

    if (!id || Object.keys(resolvedPatch).length === 0) {
      return NextResponse.json(
        { error: "Coach id and fields to update are required" },
        { status: 400 }
      );
    }

    const targetCoach = await dbGetCoachById(id);
    if (!targetCoach) {
      return NextResponse.json({ error: "Coach not found" }, { status: 404 });
    }

    const ownsCoach =
      auth.isAdmin ||
      auth.linkedCoachId === targetCoach.id ||
      (targetCoach.ownerUserId
        ? targetCoach.ownerUserId === auth.userId
        : targetCoach.email.trim().toLowerCase() === auth.email);
    if (!ownsCoach) {
      return NextResponse.json(
        { error: "Forbidden: you can only edit your own coach profile." },
        { status: 403 }
      );
    }

    // Explicitly support clearing photoUrl by sending ""
    const sanitizedPatch: Partial<Coach> = { ...resolvedPatch };
    if (sanitizedPatch.photoUrl === "") {
      sanitizedPatch.photoUrl = undefined;
    }

    // Prevent non-admins from modifying billing/tier/Stripe fields
    if (!auth.isAdmin) {
      delete sanitizedPatch.plan_tier;
      delete sanitizedPatch.pro_override;
      delete sanitizedPatch.stripe_customer_id;
      delete sanitizedPatch.stripe_account_id;
      delete sanitizedPatch.stripe_charges_enabled;
      delete sanitizedPatch.stripe_payouts_enabled;

      const PRO_ONLY_KEYS: (keyof Coach)[] = [
        "externalCalendarIcsUrl",
        "notificationSettings",
        "replyToEmail",
      ];
      const triesProFeature = PRO_ONLY_KEYS.some(
        (key) => key in sanitizedPatch && sanitizedPatch[key] !== undefined
      );
      if (triesProFeature && !isProCoach(targetCoach)) {
        return NextResponse.json(
          {
            error:
              "CheerSphere Pro ($10/month) is required for Apple/Google calendar sync and automated email notifications.",
          },
          { status: 403 }
        );
      }
    }

    // Validate external calendar .ics URL right when saved so coaches get immediate honest feedback
    let calendarVerification: { upcomingBusyCount: number } | undefined;
    if (typeof sanitizedPatch.externalCalendarIcsUrl === "string") {
      const trimmedUrl = sanitizedPatch.externalCalendarIcsUrl.trim();
      if (!trimmedUrl) {
        sanitizedPatch.externalCalendarIcsUrl = "";
      } else {
        const check = await verifyExternalIcsUrl(trimmedUrl);
        if (!check.ok) {
          return NextResponse.json(
            { error: check.error || "Could not verify calendar feed URL." },
            { status: 400 }
          );
        }
        sanitizedPatch.externalCalendarIcsUrl = check.normalizedUrl;
        calendarVerification = {
          upcomingBusyCount: check.upcomingBusyCount ?? 0,
        };
      }
    }

    const updated = await dbUpdateCoach(targetCoach.id, sanitizedPatch);
    return NextResponse.json({ coach: updated, calendarVerification });
  } catch {
    return NextResponse.json(
      { error: "Unable to update coach settings" },
      { status: 500 }
    );
  }
}
