export type SkillCategory =
  | "Tumbling"
  | "Coed Stunting"
  | "All-Girl & Group Stunting"
  | "Jumps"
  | "Flyer Training"
  | "Acro"
  | "Strength & College Prep";

export type SkillLevel =
  | "All Levels"
  | "Beginner–Intermediate"
  | "Intermediate–Advanced"
  | "Collegiate Prep";

export type ExternalPlatform =
  | "acuity"
  | "iclasspro"
  | "jackrabbit"
  | "gomotion"
  | "linktree"
  | "custom";

export type OfferingType =
  | "Private Lesson"
  | "Class & Team"
  | "Clinic & Open Gym"
  | "Gym Rental";

export interface GymLocation {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  county: string;
  lat: number;
  lng: number;
  description: string;
  amenities: string[];
  waiverNote: string;
  /** Optional direct URL to the gym's online waiver (e.g. Smartwaiver / iClassPro / PDF) */
  waiverUrl?: string;
  googleMapsUrl: string;
  coachIds: string[];
}

export interface CoachScheduleRule {
  dayOfWeek: number;
  startHour: number;
  endHour: number;
  startTime?: string; // "HH:mm" (e.g., "13:15") — overrides startHour when present
  endTime?: string; // "HH:mm" (e.g., "17:45") — overrides endHour when present
  locationId: string;
  skills?: SkillCategory[];
}

export interface Review {
  id: string;
  authorName: string;
  authorRole: string;
  rating: number;
  text: string;
  serviceName: string;
  date: string;
}

export type CoachPlanTier = "free" | "pro";

export interface CoachNotificationSettings {
  bookingConfirmation: boolean;
  coachAlert: boolean;
  cancellation: boolean;
  reminder24h: boolean;
  dailyScheduleDigest?: boolean;
}

export interface Coach {
  id: string;
  slug: string;
  name: string;
  initials: string;
  role: string;
  city: string;
  state: string;
  yearsExperience: number;
  sinceYear: number;
  homeGymId: string;
  locationIds: string[];
  accentGradient: string;
  photoUrl?: string;
  photoPosition?: string;
  headline: string;
  bio: string;
  specialties: string[];
  certifications: string[];
  paymentMethods: string[];
  paymentInstructions?: string;
  instagram?: string;
  email: string;
  ownerUserId?: string;
  rating: number;
  reviewCount: number;
  leadTimeHours: number;
  cancellationPolicy: string;
  schedule: CoachScheduleRule[];
  blockedDates?: { date: string; reason?: string }[];
  externalCalendarIcsUrl?: string;
  externalBookingUrl?: string;
  customServices?: Service[];
  reviews: Review[];
  plan_tier?: CoachPlanTier;
  pro_override?: boolean;
  stripe_customer_id?: string | null;
  stripe_account_id?: string | null;
  stripe_charges_enabled?: boolean;
  stripe_payouts_enabled?: boolean;
  onlineCheckoutEnabled?: boolean;
  replyToEmail?: string;
  notificationSettings?: CoachNotificationSettings;
  lastDailyDigestDate?: string;
}

export interface ServiceOption {
  id: string;
  durationMinutes: number;
  priceCents: number;
  label: string;
  popular?: boolean;
}

export interface Service {
  id: string;
  slug: string;
  coachId: string;
  title: string;
  category: SkillCategory;
  subcategory?: string;
  shortDescription: string;
  description: string;
  highlights: string[];
  level: SkillLevel;
  ageRange: string;
  locationIds: string[];
  options: ServiceOption[];
  popular?: boolean;
}

export interface GymSource {
  id: string;
  gymName: string;
  city: string;
  state: string;
  address: string;
  lat: number;
  lng: number;
  platform: ExternalPlatform;
  sourceUrl: string;
  extraUrls?: string[];
  autoPublish: boolean;
  status: "active" | "syncing" | "needs_review" | "error";
  lastSyncedAt: string;
  listingCount: number;
  lastSyncSummary: string;
}

export interface ImportedListing {
  id: string;
  sourceId: string;
  gymName: string;
  city: string;
  state: string;
  address: string;
  platform: ExternalPlatform;
  title: string;
  offeringType: OfferingType;
  category: SkillCategory;
  coachLabel?: string;
  durationLabel: string;
  priceCents?: number;
  priceLabel: string;
  scheduleNote?: string;
  level: string;
  externalUrl: string;
  lastSyncedAt: string;
  status: "published" | "pending_review" | "hidden";
}

export interface CoachSubmission {
  id: string;
  type: "coach" | "gym";
  name: string;
  email: string;
  city: string;
  state: string;
  gymOrUrl: string;
  details: string;
  createdAt: string;
}

export interface PopUpTimeBlock {
  startTime: string; // "HH:mm" e.g. "12:30"
  endTime: string; // "HH:mm" e.g. "15:30"
}

export interface PopUpCoachCustomOffer {
  id: string;
  title: string;
  durationMinutes: number;
  priceCents: number;
}

export interface PopUpCoachSlot {
  coachId: string;
  startTime: string; // default "HH:mm" e.g. "10:00"
  endTime: string; // default "HH:mm" e.g. "16:00"
  /** Multiple split time blocks per day, e.g. 12:30–3:30 and 5:00–8:00 */
  timeBlocks?: PopUpTimeBlock[];
  /** Optional per-date custom single window (legacy/simple multi-day) */
  dayWindows?: Record<string, PopUpTimeBlock>;
  /** Optional per-date multiple split time blocks for multi-day travel/clinic events */
  dayBlocks?: Record<string, PopUpTimeBlock[]>;
  /** Optional per-coach slot spacing override (-1 = match lesson length back-to-back, 45 = every 45m, 30 = every 30m; legacy 60 behaves as match lesson length) */
  slotIntervalMinutes?: number;
  /** Optional clinic-only custom lesson offers for this coach (e.g. 30 min $40 Flyer Stretch) */
  customOffers?: PopUpCoachCustomOffer[];
  serviceIds?: string[]; // optional subset of coach's services
  active: boolean;
}

export type PopUpEventFormat =
  | "private_slots"
  | "small_group_slots"
  | "general_admission";

export interface PopUpEvent {
  id: string;
  slug: string;
  title: string;
  /** Format: 1-on-1 slots (default), small-group class slots (3-4/hr), or general admission clinic */
  format?: PopUpEventFormat;
  /** Max athletes per time slot (small_group_slots) or total clinic capacity (general_admission) */
  maxAthletesPerSlot?: number;
  /** Slot duration in minutes for small_group_slots (e.g., 60) */
  slotDurationMinutes?: number;
  /** Start-time interval in minutes for time-slot events (-1/undefined = match lesson length back-to-back, default; options 45, 30; legacy 60 behaves as match lesson length) */
  slotIntervalMinutes?: number;
  /** Price per athlete in cents for small_group_slots or general_admission */
  priceCents?: number;
  /** Optional skill categories disabled at this venue (e.g., disable "Tumbling" if limited floor space) */
  excludedCategories?: SkillCategory[];
  date: string; // Primary / first date "YYYY-MM-DD"
  /** Full list of dates ("YYYY-MM-DD") for single or multi-day travel/pop-up events */
  dates?: string[];
  /** When true (default), automatically blocks coaches' regular weekly hours on these dates */
  overrideWeeklyAvailability?: boolean;
  /** When true, personal .ics calendar busy blocks hide overlapping clinic slots. Defaults to false (stay open + warn in Coach Hub). */
  respectExternalCalendar?: boolean;
  locationId: string;
  locationName: string;
  locationAddress: string;
  city: string;
  state: string;
  description?: string;
  /** Optional waiver disclaimer note & direct waiver URL for this clinic/venue */
  waiverNote?: string;
  waiverUrl?: string;
  hostCoachId: string;
  inviteCode: string;
  coaches: PopUpCoachSlot[];
  createdAt: string;
}

export type BookingStatus = "confirmed" | "cancelled";

export type LessonCreditStatus = "available" | "redeemed" | "expired";

export interface LessonCredit {
  id: string;
  parentEmail: string;
  coachId: string;
  amountCents: number;
  originalBookingId: string | null;
  status: LessonCreditStatus;
  createdAt: string;
  expiresAt?: string | null;
}

export interface Booking {
  id: string;
  confirmationCode: string;
  eventId?: string;
  seriesId?: string;
  seriesDates?: string[];
  skippedSeriesDates?: string[];
  serviceId: string;
  serviceTitle: string;
  optionId: string;
  durationMinutes: number;
  priceCents: number;
  coachId: string;
  coachName: string;
  coachPaymentMethods: string[];
  coachPaymentInstructions?: string;
  locationId: string;
  locationName: string;
  locationAddress: string;
  date: string;
  startTime: string;
  endTime: string;
  athleteName: string;
  athleteAge: number;
  athleteLevel: string;
  parentName?: string;
  contactEmail: string;
  contactPhone: string;
  notes?: string;
  guardianAttested: boolean;
  waiverAcknowledged: boolean;
  acceptedCancellationPolicyAt?: string;
  creditIdUsed?: string | null;
  creditAppliedCents?: number;
  creditIssuedId?: string | null;
  creditIssuedCents?: number;
  cancelledBy?: "parent" | "coach";
  reminder24hSentAt?: string | null;
  status: BookingStatus;
  paymentStatus: "pay_at_lesson" | "paid" | "refunded" | "cancelled";
  paidDirectly?: boolean;
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  stripeRefundId?: string;
  nonPaymentFlagged?: boolean;
  nonPaymentNote?: string;
  priorUnpaidFlags?: number;
  rescheduledFrom?: {
    date: string;
    startTime: string;
    endTime: string;
    updatedAt: string;
  };
  emailNotificationPreview?: {
    parentSubject: string;
    coachSubject: string;
    deliveredVia: "resend_live" | "preview_mode" | "pro_required";
  };
  createdAt: string;
}
