import { getSupabaseServerAdmin } from "./supabase";
import { PILOT_PRO_COACH_NAMES } from "./coachTier";
import {
  addLiveCoach,
  getLiveCoachById,
  listLiveCoaches,
  sortCoachesFounderFirst,
  updateLiveCoach,
} from "./coachStore";
import { getServicesByCoach, resolveServiceAliasId } from "./data";
import { isStripeConfigured } from "./stripe";
import {
  addLiveLocation,
  getLiveLocationById,
  listLiveLocations,
} from "./locationStore";
import {
  deleteLocalPopUpEvent,
  getLocalPopUpEvent,
  listLocalPopUpEvents,
  upsertLocalPopUpEvent,
} from "./eventStore";
import {
  createBooking as createLocalBooking,
  getBookingById as getLocalBookingById,
  listBookings as listLocalBookings,
  updateBooking as updateLocalBooking,
} from "./store";
import {
  addSubmission as addLocalSubmission,
  listGymSources as listLocalGymSources,
  listImportedListings as listLocalImportedListings,
  listSubmissions as listLocalSubmissions,
} from "./importer";
import {
  Booking,
  Coach,
  CoachSubmission,
  GymLocation,
  GymSource,
  ImportedListing,
  LessonCredit,
  LessonCreditStatus,
  PopUpEvent,
  Service,
} from "./types";

interface CoachDbRow {
  data: Coach;
  plan_tier?: string | null;
  pro_override?: boolean | null;
  stripe_customer_id?: string | null;
  stripe_account_id?: string | null;
  stripe_charges_enabled?: boolean | null;
  stripe_payouts_enabled?: boolean | null;
}

function hydrateCoachRow(row: CoachDbRow): Coach {
  const base = row.data as Coach;
  const isPilotName = PILOT_PRO_COACH_NAMES.has(
    (base.name || "").trim().toLowerCase()
  );

  const hasColumnTier =
    row.plan_tier === "pro" || row.plan_tier === "free";
  const resolvedTier: "free" | "pro" = hasColumnTier
    ? (row.plan_tier as "free" | "pro")
    : base.plan_tier === "pro" || base.plan_tier === "free"
    ? base.plan_tier
    : isPilotName
    ? "pro"
    : "free";

  const hasColumnOverride = typeof row.pro_override === "boolean";
  const resolvedOverride = hasColumnOverride
    ? Boolean(row.pro_override)
    : typeof base.pro_override === "boolean"
    ? base.pro_override
    : isPilotName;

  return {
    ...base,
    plan_tier: resolvedTier,
    pro_override: resolvedOverride,
    stripe_customer_id:
      row.stripe_customer_id !== undefined
        ? row.stripe_customer_id
        : base.stripe_customer_id ?? null,
    stripe_account_id:
      row.stripe_account_id !== undefined
        ? row.stripe_account_id
        : base.stripe_account_id ?? null,
    stripe_charges_enabled:
      typeof row.stripe_charges_enabled === "boolean"
        ? row.stripe_charges_enabled
        : Boolean(base.stripe_charges_enabled),
    stripe_payouts_enabled:
      typeof row.stripe_payouts_enabled === "boolean"
        ? row.stripe_payouts_enabled
        : Boolean(base.stripe_payouts_enabled),
  };
}

function isMissingColumnError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  return (
    e.code === "42703" ||
    Boolean(e.message && /plan_tier|pro_override|stripe_customer_id|column.*does not exist/i.test(e.message))
  );
}

function buildCoachUpsertRow(coach: Coach, includeTierCols: boolean) {
  const baseRow = {
    id: coach.id,
    slug: coach.slug,
    data: coach,
    updated_at: new Date().toISOString(),
  };
  if (!includeTierCols) return baseRow;
  return {
    ...baseRow,
    plan_tier: coach.plan_tier === "pro" ? "pro" : "free",
    pro_override: Boolean(coach.pro_override),
    stripe_customer_id: coach.stripe_customer_id ?? null,
    stripe_account_id: coach.stripe_account_id ?? null,
    stripe_charges_enabled: Boolean(coach.stripe_charges_enabled),
    stripe_payouts_enabled: Boolean(coach.stripe_payouts_enabled),
  };
}

/**
 * Coaches — Supabase Postgres with seamless local store fallback
 */
export async function dbListCoaches(): Promise<Coach[]> {
  const admin = getSupabaseServerAdmin();
  if (!admin) return listLiveCoaches();

  try {
    let rows: CoachDbRow[] | null = null;
    const withCols = await admin
      .from("coaches")
      .select(
        "data, plan_tier, pro_override, stripe_customer_id, stripe_account_id, stripe_charges_enabled, stripe_payouts_enabled"
      );

    if (withCols.error) {
      if (!isMissingColumnError(withCols.error)) throw withCols.error;
      const fallback = await admin.from("coaches").select("data");
      if (fallback.error) throw fallback.error;
      rows = (fallback.data || []) as CoachDbRow[];
    } else {
      rows = (withCols.data || []) as CoachDbRow[];
    }

    if (!rows || rows.length === 0) {
      const seed = listLiveCoaches();
      const upsertRes = await admin.from("coaches").upsert(
        seed.map((c) => buildCoachUpsertRow(c, true)),
        { onConflict: "id" }
      );
      if (upsertRes.error && isMissingColumnError(upsertRes.error)) {
        await admin.from("coaches").upsert(
          seed.map((c) => buildCoachUpsertRow(c, false)),
          { onConflict: "id" }
        );
      }
      return seed;
    }

    return sortCoachesFounderFirst(rows.map(hydrateCoachRow));
  } catch (err) {
    console.error("Supabase dbListCoaches fallback:", err);
    return listLiveCoaches();
  }
}

export async function dbGetCoachById(idOrSlug: string): Promise<Coach | undefined> {
  const all = await dbListCoaches();
  return all.find((c) => c.id === idOrSlug || c.slug === idOrSlug);
}

export async function dbUpdateCoach(
  id: string,
  patch: Partial<Coach>
): Promise<Coach | undefined> {
  const localUpdated = updateLiveCoach(id, patch);
  const admin = getSupabaseServerAdmin();
  if (!admin) return localUpdated;

  try {
    const existing = await dbGetCoachById(id);
    if (!existing) return localUpdated;
    const merged: Coach = { ...existing, ...patch };
    const { error } = await admin
      .from("coaches")
      .upsert(buildCoachUpsertRow(merged, true), { onConflict: "id" });
    if (error) {
      if (!isMissingColumnError(error)) throw error;
      const fallback = await admin
        .from("coaches")
        .upsert(buildCoachUpsertRow(merged, false), { onConflict: "id" });
      if (fallback.error) throw fallback.error;
    }
    return merged;
  } catch (err) {
    console.error("Supabase dbUpdateCoach fallback:", err);
    return localUpdated;
  }
}

export async function dbCreateCoach(coach: Coach): Promise<Coach> {
  addLiveCoach(coach);
  const admin = getSupabaseServerAdmin();
  if (!admin) return coach;

  try {
    const { error } = await admin
      .from("coaches")
      .upsert(buildCoachUpsertRow(coach, true), { onConflict: "id" });
    if (error && isMissingColumnError(error)) {
      await admin
        .from("coaches")
        .upsert(buildCoachUpsertRow(coach, false), { onConflict: "id" });
    }
  } catch (err) {
    console.error("Supabase dbCreateCoach fallback:", err);
  }
  return coach;
}

export function getServicesForCoach(coach: Coach): Service[] {
  if (Array.isArray(coach.customServices)) {
    return coach.customServices;
  }
  return getServicesByCoach(coach.id);
}

export async function dbListAllServices(): Promise<Service[]> {
  const coaches = await dbListCoaches();
  return coaches.flatMap((c) => getServicesForCoach(c));
}

export function toPublicCoach(coach: Coach): Coach {
  const onlineCheckoutEnabled = Boolean(
    isStripeConfigured() &&
      coach.stripe_account_id &&
      coach.stripe_charges_enabled
  );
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

export async function dbGetServiceById(
  idOrSlug: string
): Promise<Service | undefined> {
  const all = await dbListAllServices();
  const direct = all.find((s) => s.id === idOrSlug || s.slug === idOrSlug);
  if (direct) return direct;
  const aliased = resolveServiceAliasId(idOrSlug);
  if (aliased !== idOrSlug) {
    return all.find((s) => s.id === aliased || s.slug === aliased);
  }
  return undefined;
}

/**
 * Locations — Supabase Postgres with seamless local store fallback
 */
export async function dbListLocations(): Promise<GymLocation[]> {
  const admin = getSupabaseServerAdmin();
  if (!admin) return listLiveLocations();

  try {
    const { data, error } = await admin.from("locations").select("id, data");
    if (error) throw error;

    const realRows = (data || []).filter(
      (r) => !String(r.id || "").startsWith(POPUP_EVENT_KEY_PREFIX)
    );

    if (realRows.length === 0) {
      const seed = listLiveLocations();
      await admin.from("locations").upsert(
        seed.map((l) => ({ id: l.id, slug: l.slug, data: l })),
        { onConflict: "id" }
      );
      return seed;
    }

    return realRows.map((row) => row.data as GymLocation);
  } catch (err) {
    console.error("Supabase dbListLocations fallback:", err);
    return listLiveLocations();
  }
}

export async function dbGetLocationById(
  idOrSlug: string
): Promise<GymLocation | undefined> {
  const all = await dbListLocations();
  return (
    all.find((l) => l.id === idOrSlug || l.slug === idOrSlug) ||
    getLiveLocationById(idOrSlug)
  );
}

export async function dbAddLocation(location: GymLocation): Promise<GymLocation> {
  addLiveLocation(location);
  const admin = getSupabaseServerAdmin();
  if (!admin) return location;

  try {
    await admin.from("locations").upsert(
      {
        id: location.id,
        slug: location.slug,
        data: location,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" }
    );
  } catch (err) {
    console.error("Supabase dbAddLocation fallback:", err);
  }
  return location;
}

const LEGACY_DEMO_BOOKING_IDS = new Set([
  "bk_seed_101",
  "bk_seed_102",
  "bk_seed_103",
]);

/**
 * Bookings — Supabase Postgres with seamless local store fallback
 */
export async function dbListBookings(): Promise<Booking[]> {
  const admin = getSupabaseServerAdmin();
  if (!admin) {
    return listLocalBookings().filter((b) => !LEGACY_DEMO_BOOKING_IDS.has(b.id));
  }

  try {
    const { data, error } = await admin
      .from("bookings")
      .select("id, data")
      .order("created_at", { ascending: false });
    if (error) throw error;

    if (!data || data.length === 0) {
      return [];
    }

    const demoIdsPresent = data
      .map((r) => r.id as string)
      .filter((id) => LEGACY_DEMO_BOOKING_IDS.has(id));
    if (demoIdsPresent.length > 0) {
      await admin.from("bookings").delete().in("id", demoIdsPresent);
    }

    return data
      .filter((row) => !LEGACY_DEMO_BOOKING_IDS.has(row.id as string))
      .map((row) => row.data as Booking);
  } catch (err) {
    console.error("Supabase dbListBookings fallback:", err);
    return listLocalBookings().filter((b) => !LEGACY_DEMO_BOOKING_IDS.has(b.id));
  }
}

export async function dbGetBookingById(
  idOrCode: string
): Promise<Booking | undefined> {
  const all = await dbListBookings();
  const q = idOrCode.trim().toLowerCase();
  return (
    all.find(
      (b) => b.id.toLowerCase() === q || b.confirmationCode.toLowerCase() === q
    ) || getLocalBookingById(idOrCode)
  );
}

function isMissingBookingColumnError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  return (
    e.code === "42703" ||
    Boolean(
      e.message &&
        /accepted_cancellation_policy_at|credit_id_used|reminder_24h_sent_at|column.*does not exist/i.test(
          e.message
        )
    )
  );
}

function isMissingCreditsTableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  return (
    e.code === "42P01" ||
    e.code === "PGRST205" ||
    Boolean(e.message && /lesson_credits.*does not exist|schema cache/i.test(e.message))
  );
}

function buildBookingUpsertRow(booking: Booking, includeExtraCols: boolean) {
  const base = {
    id: booking.id,
    confirmation_code: booking.confirmationCode,
    coach_id: booking.coachId,
    contact_email: booking.contactEmail,
    status: booking.status,
    data: booking,
    created_at: booking.createdAt,
  };
  if (!includeExtraCols) return base;
  return {
    ...base,
    accepted_cancellation_policy_at:
      booking.acceptedCancellationPolicyAt ?? null,
    credit_id_used: booking.creditIdUsed ?? null,
    reminder_24h_sent_at: booking.reminder24hSentAt ?? null,
  };
}

export async function dbCreateBooking(booking: Booking): Promise<Booking> {
  const admin = getSupabaseServerAdmin();
  if (!admin) {
    createLocalBooking(booking);
    return booking;
  }

  let { error } = await admin
    .from("bookings")
    .upsert(buildBookingUpsertRow(booking, true), { onConflict: "id" });
  if (error && isMissingBookingColumnError(error)) {
    const retry = await admin
      .from("bookings")
      .upsert(buildBookingUpsertRow(booking, false), { onConflict: "id" });
    error = retry.error;
  }
  if (error) {
    console.error("Supabase dbCreateBooking error:", error);
    throw new Error(`Failed to persist booking: ${error.message}`);
  }
  createLocalBooking(booking);
  return booking;
}

export async function dbUpdateBooking(
  id: string,
  patch: Partial<Booking>
): Promise<Booking | undefined> {
  const localUpdated = updateLocalBooking(id, patch);
  const admin = getSupabaseServerAdmin();
  if (!admin) return localUpdated;

  try {
    const existing = await dbGetBookingById(id);
    if (!existing) return localUpdated;
    const merged: Booking = { ...existing, ...patch };
    const { error } = await admin
      .from("bookings")
      .upsert(buildBookingUpsertRow(merged, true), { onConflict: "id" });
    if (error && isMissingBookingColumnError(error)) {
      await admin
        .from("bookings")
        .upsert(buildBookingUpsertRow(merged, false), { onConflict: "id" });
    }
    return merged;
  } catch (err) {
    console.error("Supabase dbUpdateBooking fallback:", err);
    return localUpdated;
  }
}

/**
 * Lesson Credits — Supabase Postgres with graceful local fallback
 */
const globalCreditsStore = globalThis as typeof globalThis & {
  __cheersphereLessonCredits?: LessonCredit[];
};

function getLocalCredits(): LessonCredit[] {
  if (!globalCreditsStore.__cheersphereLessonCredits) {
    globalCreditsStore.__cheersphereLessonCredits = [];
  }
  return globalCreditsStore.__cheersphereLessonCredits;
}

interface LessonCreditRow {
  id: string;
  parent_email: string;
  coach_id: string;
  amount_cents: number;
  original_booking_id: string | null;
  status: string;
  created_at: string;
  expires_at: string | null;
}

function rowToLessonCredit(row: LessonCreditRow): LessonCredit {
  return {
    id: row.id,
    parentEmail: row.parent_email,
    coachId: row.coach_id,
    amountCents: row.amount_cents,
    originalBookingId: row.original_booking_id,
    status: (row.status === "redeemed" || row.status === "expired"
      ? row.status
      : "available") as LessonCreditStatus,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

function isUnexpired(credit: LessonCredit): boolean {
  if (!credit.expiresAt) return true;
  return new Date(credit.expiresAt).getTime() > Date.now();
}

export async function dbListLessonCredits(filter?: {
  parentEmail?: string;
  coachId?: string;
  status?: LessonCreditStatus;
}): Promise<LessonCredit[]> {
  const emailNorm = filter?.parentEmail?.trim().toLowerCase();
  const applyFilter = (list: LessonCredit[]) =>
    list.filter((c) => {
      if (emailNorm && c.parentEmail.trim().toLowerCase() !== emailNorm) {
        return false;
      }
      if (filter?.coachId && c.coachId !== filter.coachId) {
        return false;
      }
      if (filter?.status && c.status !== filter.status) {
        return false;
      }
      if (filter?.status === "available" && !isUnexpired(c)) {
        return false;
      }
      return true;
    });

  const admin = getSupabaseServerAdmin();
  if (!admin) return applyFilter(getLocalCredits());

  try {
    let query = admin
      .from("lesson_credits")
      .select("*")
      .order("created_at", { ascending: false });
    if (filter?.coachId) query = query.eq("coach_id", filter.coachId);
    if (filter?.status) query = query.eq("status", filter.status);
    const { data, error } = await query;
    if (error) {
      if (isMissingCreditsTableError(error)) {
        return applyFilter(getLocalCredits());
      }
      throw error;
    }
    return applyFilter(((data || []) as LessonCreditRow[]).map(rowToLessonCredit));
  } catch (err) {
    console.error("Supabase dbListLessonCredits fallback:", err);
    return applyFilter(getLocalCredits());
  }
}

export async function dbCreateLessonCredit(
  credit: LessonCredit
): Promise<LessonCredit> {
  const normalized: LessonCredit = {
    ...credit,
    parentEmail: credit.parentEmail.trim().toLowerCase(),
  };

  const localList = getLocalCredits();
  if (!localList.some((c) => c.id === normalized.id)) {
    localList.unshift(normalized);
  }

  const admin = getSupabaseServerAdmin();
  if (!admin) return normalized;

  try {
    const { error } = await admin.from("lesson_credits").upsert(
      {
        id: normalized.id,
        parent_email: normalized.parentEmail,
        coach_id: normalized.coachId,
        amount_cents: normalized.amountCents,
        original_booking_id: normalized.originalBookingId,
        status: normalized.status,
        created_at: normalized.createdAt,
        expires_at: normalized.expiresAt ?? null,
      },
      { onConflict: "id" }
    );
    if (error && !isMissingCreditsTableError(error)) {
      console.error("Supabase dbCreateLessonCredit error:", error);
    }
  } catch (err) {
    console.error("Supabase dbCreateLessonCredit fallback:", err);
  }
  return normalized;
}

export async function dbRedeemLessonCredit(
  creditId: string,
  parentEmail: string,
  coachId: string
): Promise<LessonCredit | null> {
  const emailNorm = parentEmail.trim().toLowerCase();
  const admin = getSupabaseServerAdmin();

  if (admin) {
    try {
      const { data: existingRow, error: fetchErr } = await admin
        .from("lesson_credits")
        .select("*")
        .eq("id", creditId)
        .eq("coach_id", coachId)
        .eq("status", "available")
        .maybeSingle();

      if (fetchErr) {
        if (!isMissingCreditsTableError(fetchErr)) {
          throw fetchErr;
        }
      } else if (existingRow) {
        const credit = rowToLessonCredit(existingRow as LessonCreditRow);
        if (
          credit.parentEmail.trim().toLowerCase() !== emailNorm ||
          !isUnexpired(credit)
        ) {
          return null;
        }
        const { data: updatedRows, error: updateErr } = await admin
          .from("lesson_credits")
          .update({ status: "redeemed" })
          .eq("id", creditId)
          .eq("status", "available")
          .select("*");
        if (updateErr) throw updateErr;
        if (!updatedRows || updatedRows.length === 0) return null;

        const redeemed = rowToLessonCredit(updatedRows[0] as LessonCreditRow);
        const localHit = getLocalCredits().find((c) => c.id === creditId);
        if (localHit) localHit.status = "redeemed";
        return redeemed;
      } else {
        return null;
      }
    } catch (err) {
      console.error("Supabase dbRedeemLessonCredit fallback:", err);
    }
  }

  // Local fallback
  const local = getLocalCredits().find(
    (c) =>
      c.id === creditId &&
      c.coachId === coachId &&
      c.status === "available" &&
      c.parentEmail.trim().toLowerCase() === emailNorm &&
      isUnexpired(c)
  );
  if (!local) return null;
  local.status = "redeemed";
  return { ...local };
}

const SUPABASE_PAGE_SIZE = 1000;
const SUPABASE_MAX_PAGES = 25;

async function fetchAllSupabaseRows<T>(
  fetchPage: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const all: T[] = [];
  for (let page = 0; page < SUPABASE_MAX_PAGES; page += 1) {
    const from = page * SUPABASE_PAGE_SIZE;
    const to = from + SUPABASE_PAGE_SIZE - 1;
    const { data, error } = await fetchPage(from, to);
    if (error) throw error;
    const batch = data || [];
    all.push(...batch);
    if (batch.length < SUPABASE_PAGE_SIZE) break;
  }
  return all;
}

function clearCatalogCache() {
  const g = globalThis as typeof globalThis & {
    __cheersphereCatalogSnapshot?: unknown;
  };
  g.__cheersphereCatalogSnapshot = undefined;
}

/**
 * Gym Sources — Supabase Postgres with local fallback (paginates past 1,000-row ceiling)
 */
export async function dbListGymSources(): Promise<GymSource[]> {
  const admin = getSupabaseServerAdmin();
  if (!admin) return listLocalGymSources();

  try {
    const data = await fetchAllSupabaseRows<{ id: string; data: GymSource }>(
      (from, to) => admin.from("gym_sources").select("id, data").range(from, to)
    );

    const realRows = (data || []).filter(
      (r) => !String(r.id || "").startsWith(POPUP_EVENT_KEY_PREFIX)
    );

    if (realRows.length === 0) {
      const seed = listLocalGymSources();
      if (seed.length > 0) {
        await admin.from("gym_sources").upsert(
          seed.map((s) => ({ id: s.id, data: s })),
          { onConflict: "id" }
        );
      }
      return seed;
    }

    const existing = realRows.map((r) => r.data as GymSource);
    const seed = listLocalGymSources();
    const missingCollegeSeeds = seed.filter(
      (s) =>
        (s.platform === "linktree" ||
          s.id.startsWith("src_college_") ||
          s.id.startsWith("src_tour_")) &&
        !existing.some((e) => e.id === s.id)
    );
    if (missingCollegeSeeds.length > 0) {
      await admin.from("gym_sources").upsert(
        missingCollegeSeeds.map((s) => ({ id: s.id, data: s })),
        { onConflict: "id" }
      );
      const seedListings = listLocalImportedListings(false).filter((l) =>
        missingCollegeSeeds.some((s) => s.id === l.sourceId)
      );
      if (seedListings.length > 0) {
        await dbUpsertImportedListings(seedListings);
      }
      return [...existing, ...missingCollegeSeeds];
    }

    return existing;
  } catch (err) {
    console.error("Supabase dbListGymSources fallback:", err);
    return listLocalGymSources();
  }
}

export async function dbUpsertGymSource(source: GymSource): Promise<void> {
  const admin = getSupabaseServerAdmin();
  if (!admin) return;
  try {
    await admin.from("gym_sources").upsert(
      { id: source.id, data: source, updated_at: new Date().toISOString() },
      { onConflict: "id" }
    );
    clearCatalogCache();
  } catch (err) {
    console.error("Supabase dbUpsertGymSource fallback:", err);
  }
}

export async function dbDeleteGymSource(sourceId: string): Promise<void> {
  const admin = getSupabaseServerAdmin();
  if (!admin) return;
  try {
    await admin.from("imported_listings").delete().eq("source_id", sourceId);
    await admin.from("gym_sources").delete().eq("id", sourceId);
    clearCatalogCache();
  } catch (err) {
    console.error("Supabase dbDeleteGymSource fallback:", err);
  }
}

/**
 * Imported Listings — Supabase Postgres with local fallback (paginates past 1,000-row ceiling)
 */
export async function dbListImportedListings(
  onlyPublished = false
): Promise<ImportedListing[]> {
  const admin = getSupabaseServerAdmin();
  if (!admin) return listLocalImportedListings(onlyPublished);

  try {
    const data = await fetchAllSupabaseRows<{ data: ImportedListing }>(
      (from, to) => {
        const q = admin.from("imported_listings").select("data");
        return (onlyPublished ? q.eq("status", "published") : q).range(
          from,
          to
        );
      }
    );

    let all: ImportedListing[];
    if (!data || data.length === 0) {
      if (onlyPublished) return [];
      all = listLocalImportedListings(false);
      if (all.length > 0) {
        await admin.from("imported_listings").upsert(
          all.map((l) => ({
            id: l.id,
            source_id: l.sourceId,
            status: l.status,
            data: l,
          })),
          { onConflict: "id" }
        );
      }
    } else {
      all = data.map((r) => r.data as ImportedListing);
    }

    return onlyPublished ? all.filter((l) => l.status === "published") : all;
  } catch (err) {
    console.error("Supabase dbListImportedListings fallback:", err);
    return listLocalImportedListings(onlyPublished);
  }
}

export async function dbUpsertImportedListings(
  listings: ImportedListing[]
): Promise<void> {
  const admin = getSupabaseServerAdmin();
  if (!admin || listings.length === 0) return;
  try {
    await admin.from("imported_listings").upsert(
      listings.map((l) => ({
        id: l.id,
        source_id: l.sourceId,
        status: l.status,
        data: l,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "id" }
    );
    clearCatalogCache();
  } catch (err) {
    console.error("Supabase dbUpsertImportedListings fallback:", err);
  }
}

export async function dbReplaceListingsForSource(
  sourceId: string,
  listings: ImportedListing[]
): Promise<void> {
  const admin = getSupabaseServerAdmin();
  if (!admin) return;
  try {
    await admin.from("imported_listings").delete().eq("source_id", sourceId);
    if (listings.length > 0) {
      await dbUpsertImportedListings(listings);
    }
    clearCatalogCache();
  } catch (err) {
    console.error("Supabase dbReplaceListingsForSource fallback:", err);
  }
}

/**
 * Pending Coach & Gym Portal Submissions — Supabase Postgres with local fallback
 */
export async function dbListSubmissions(): Promise<CoachSubmission[]> {
  const admin = getSupabaseServerAdmin();
  if (!admin) return listLocalSubmissions();

  try {
    const { data, error } = await admin
      .from("submissions")
      .select("data")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data || []).map((r) => r.data as CoachSubmission);
  } catch (err) {
    console.error("Supabase dbListSubmissions fallback:", err);
    return listLocalSubmissions();
  }
}

export async function dbAddSubmission(
  sub: CoachSubmission
): Promise<CoachSubmission> {
  addLocalSubmission(sub);
  const admin = getSupabaseServerAdmin();
  if (!admin) return sub;

  try {
    await admin.from("submissions").upsert(
      {
        id: sub.id,
        type: sub.type,
        data: sub,
        created_at: sub.createdAt,
      },
      { onConflict: "id" }
    );
  } catch (err) {
    console.error("Supabase dbAddSubmission fallback:", err);
  }
  return sub;
}

/**
 * Platform Analytics — Supabase Postgres with local fallback
 */
export interface PlatformAnalyticsData {
  outboundClicks30d: number;
  unmetSearches: { query: string; searches: number; lastSearchedAt: string }[];
}

export async function dbReadAnalytics(): Promise<PlatformAnalyticsData | null> {
  const admin = getSupabaseServerAdmin();
  if (!admin) return null;
  try {
    const { data, error } = await admin
      .from("app_analytics")
      .select("data")
      .eq("id", "global")
      .maybeSingle();
    if (error) throw error;
    if (!data?.data) {
      return { outboundClicks30d: 0, unmetSearches: [] };
    }
    return data.data as PlatformAnalyticsData;
  } catch (err) {
    console.error("Supabase dbReadAnalytics fallback:", err);
    return null;
  }
}

export async function dbSaveAnalytics(
  payload: PlatformAnalyticsData
): Promise<void> {
  const admin = getSupabaseServerAdmin();
  if (!admin) return;
  try {
    await admin.from("app_analytics").upsert(
      { id: "global", data: payload, updated_at: new Date().toISOString() },
      { onConflict: "id" }
    );
  } catch (err) {
    console.error("Supabase dbSaveAnalytics fallback:", err);
  }
}

/**
 * Multi-Coach Pop-Up Events — stored in Supabase Postgres (`app_analytics`,
 * with automatic seamless fallback to `gym_sources` if `app_analytics` hasn't
 * been created in production Supabase yet) + local fallback.
 */
const POPUP_EVENT_KEY_PREFIX = "popup_event_";

export async function dbListPopUpEvents(): Promise<PopUpEvent[]> {
  const admin = getSupabaseServerAdmin();
  if (!admin) return listLocalPopUpEvents();

  const merged = new Map<string, PopUpEvent>();

  // 1. Canonical `popup_events` table (highest priority)
  try {
    const { data, error } = await admin
      .from("popup_events")
      .select("id, data");
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        const evt = row.data as PopUpEvent;
        if (evt?.id && evt?.slug && !merged.has(evt.id)) {
          merged.set(evt.id, evt);
        }
      }
    }
  } catch (err) {
    console.error("Supabase dbListPopUpEvents (popup_events) error:", err);
  }

  // 2. Seamless legacy read fallback for clinics created before `popup_events` existed
  for (const table of ["locations", "app_analytics", "gym_sources"] as const) {
    try {
      const { data, error } = await admin
        .from(table)
        .select("id, data")
        .like("id", `${POPUP_EVENT_KEY_PREFIX}%`);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const evt = row.data as PopUpEvent;
          if (evt?.id && evt?.slug && !merged.has(evt.id)) {
            merged.set(evt.id, evt);
          }
        }
      }
    } catch (err) {
      console.error(`Supabase dbListPopUpEvents (${table}) error:`, err);
    }
  }

  if (merged.size > 0) {
    return Array.from(merged.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );
  }
  return listLocalPopUpEvents();
}

export async function dbGetPopUpEvent(
  idOrSlug: string
): Promise<PopUpEvent | undefined> {
  const all = await dbListPopUpEvents();
  const found = all.find((e) => e.id === idOrSlug || e.slug === idOrSlug);
  return found || getLocalPopUpEvent(idOrSlug);
}

export async function dbUpsertPopUpEvent(
  event: PopUpEvent
): Promise<PopUpEvent> {
  upsertLocalPopUpEvent(event);
  const admin = getSupabaseServerAdmin();
  if (!admin) return event;

  // 1. Write to canonical `popup_events` table first
  const { error: canonicalErr } = await admin.from("popup_events").upsert(
    {
      id: event.id,
      slug: event.slug,
      host_coach_id: event.hostCoachId,
      data: event,
    },
    { onConflict: "id" }
  );
  if (!canonicalErr) {
    // Clean up any legacy copy in fallback tables so `popup_events` is the single source of truth
    for (const table of ["locations", "app_analytics", "gym_sources"] as const) {
      await admin
        .from(table)
        .delete()
        .eq("id", `${POPUP_EVENT_KEY_PREFIX}${event.id}`)
        .then(() => {}, () => {});
    }
    return event;
  }

  console.error(
    "Supabase dbUpsertPopUpEvent (popup_events) error:",
    canonicalErr.message
  );

  // 2. Fallback if running against an older DB without `popup_events`
  const updatedAt = new Date().toISOString();
  const { error: locErr } = await admin.from("locations").upsert(
    {
      id: `${POPUP_EVENT_KEY_PREFIX}${event.id}`,
      slug: `${POPUP_EVENT_KEY_PREFIX}${event.slug}`,
      data: event,
      updated_at: updatedAt,
    },
    { onConflict: "id" }
  );
  if (!locErr) return event;

  throw new Error(
    `Failed to persist pop-up event: ${canonicalErr.message || locErr.message}`
  );
}

export async function dbDeletePopUpEvent(id: string): Promise<void> {
  deleteLocalPopUpEvent(id);
  const admin = getSupabaseServerAdmin();
  if (!admin) return;
  try {
    await admin.from("popup_events").delete().eq("id", id);
  } catch (err) {
    console.error("Supabase dbDeletePopUpEvent (popup_events) error:", err);
  }
  for (const table of ["locations", "app_analytics", "gym_sources"] as const) {
    try {
      await admin
        .from(table)
        .delete()
        .eq("id", `${POPUP_EVENT_KEY_PREFIX}${id}`);
    } catch (err) {
      console.error(`Supabase dbDeletePopUpEvent (${table}) error:`, err);
    }
  }
}
