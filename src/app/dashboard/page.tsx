"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  Building2,
  Calendar,
  CalendarClock,
  CalendarOff,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Flag,
  Globe,
  HelpCircle,
  Link2,
  Lock,
  Mail,
  MapPin,
  MousePointerClick,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import {
  Booking,
  Coach,
  CoachNotificationSettings,
  CoachScheduleRule,
  CoachSubmission,
  GymLocation,
  GymSource,
  ImportedListing,
  PopUpEvent,
  Service,
  SkillCategory,
} from "@/lib/types";
import {
  COACHES,
  LOCATIONS,
  SERVICES,
  SKILL_CATEGORIES,
  SKILL_SUBCATEGORIES,
  formatPrice,
  getServicesByCoach,
} from "@/lib/data";
import {
  formatTime12h,
  getPopUpEventDates,
  ruleToTime24,
} from "@/lib/availability";
import { CoachAvatar } from "@/components/CoachAvatar";
import { CoachPopUpEventsTab } from "@/components/CoachPopUpEventsTab";
import {
  NetPayoutCalculator,
  ProBillingCard,
  ProEarlyAccessBanner,
  ProLockedSection,
  StripeConnectStatusCard,
} from "@/components/CoachProWidgets";
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  isProCoach,
} from "@/lib/coachTier";
import { CANCELLATION_POLICY } from "@/lib/policies";
import { GymPicker } from "@/components/GymPicker";
import { AddToHomeScreenButton } from "@/components/AddToHomeScreenButton";
import { PushNotificationToggle } from "@/components/PushNotificationToggle";
import { SegmentedGlide } from "@/components/SegmentedGlide";
import { HoldToConfirmButton } from "@/components/HoldToConfirmButton";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { authFetch } from "@/lib/authFetch";
import { AdminEmailTesterCard } from "@/components/AdminEmailTesterCard";
import { getLinkedCoachIdForEmail, isOwnerAdminEmail } from "@/lib/admin";

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const PAYMENT_OPTIONS = ["Venmo", "Zelle", "Cash at Lesson", "Apple Cash"];

function timeStrToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

function CoachHowToGuide({
  title,
  steps,
  defaultOpen = false,
}: {
  title: string;
  steps: { label: string; detail: string }[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-2xl border border-brand-200/80 bg-brand-50/50 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-brand-50 transition-colors"
      >
        <span className="inline-flex items-center gap-2 text-xs font-bold text-brand-900">
          <HelpCircle className="w-4 h-4 text-brand-600 shrink-0" />
          {title}
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 shrink-0">
          {open ? "Hide directions" : "Show directions"}
          {open ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </span>
      </button>
      {open && (
        <ul className="px-4 pb-4 pt-1 space-y-2 border-t border-brand-200/60">
          {steps.map((s) => (
            <li
              key={s.label}
              className="text-xs text-slate-700 leading-relaxed flex items-start gap-2"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-brand-500 mt-1.5 shrink-0" />
              <span>
                <strong className="text-slate-900">{s.label}:</strong>{" "}
                {s.detail}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function CoachDashboardPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authRole, setAuthRole] = useState<
    "admin" | "coach" | "parent" | "gym" | "guest"
  >("guest");
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [linkedCoachId, setLinkedCoachId] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"admin" | "coach">("admin");
  const [coachTab, setCoachTab] = useState<
    "overview" | "schedule" | "payments" | "notifications"
  >("overview");
  const [coaches, setCoaches] = useState<Coach[]>(COACHES);
  const [locations, setLocations] = useState<GymLocation[]>(LOCATIONS);
  const [selectedCoachId, setSelectedCoachId] = useState<string>(COACHES[0].id);
  const [copiedLink, setCopiedLink] = useState(false);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [sources, setSources] = useState<GymSource[]>([]);
  const [listings, setListings] = useState<ImportedListing[]>([]);
  const [submissions, setSubmissions] = useState<CoachSubmission[]>([]);
  const [popupEvents, setPopupEvents] = useState<PopUpEvent[]>([]);
  const [outboundClicks30d, setOutboundClicks30d] = useState<number>(0);
  const [unmetSearches, setUnmetSearches] = useState<
    { query: string; searches: number; lastSearchedAt: string }[]
  >([]);
  const [loading, setLoading] = useState(true);

  // Coach Profile & Payment Editor State
  const [profileForm, setProfileForm] = useState({
    photoUrl: "",
    headline: "",
    bio: "",
    city: "",
    state: "",
    email: "",
    instagram: "",
    externalBookingUrl: "",
    certifications: "",
    specialties: "",
    paymentMethods: [] as string[],
    paymentInstructions: "",
    cancellationPolicy: "",
    leadTimeHours: 12,
    replyToEmail: "",
    notificationSettings: { ...DEFAULT_NOTIFICATION_SETTINGS } as CoachNotificationSettings,
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);
  const [savingPayments, setSavingPayments] = useState(false);
  const [paymentsSavedMsg, setPaymentsSavedMsg] = useState<string | null>(null);
  const [savingNotifications, setSavingNotifications] = useState(false);
  const [notificationsSavedMsg, setNotificationsSavedMsg] = useState<
    string | null
  >(null);
  const [notificationsErrorMsg, setNotificationsErrorMsg] = useState<
    string | null
  >(null);
  const [bookingsFilter, setBookingsFilter] = useState<"upcoming" | "past">(
    "upcoming"
  );
  const [refundToastMsg, setRefundToastMsg] = useState<string | null>(null);
  const [cancellingBookingId, setCancellingBookingId] = useState<string | null>(
    null
  );
  const [stripeConnectLoading, setStripeConnectLoading] = useState(false);
  const [stripeConnectMsg, setStripeConnectMsg] = useState<string | null>(null);
  const [stripeConnectError, setStripeConnectError] = useState<string | null>(
    null
  );
  const handledStripeReturnRef = useRef(false);

  useEffect(() => {
    if (!authChecked || typeof window === "undefined") return;
    if (handledStripeReturnRef.current) return;

    const params = new URLSearchParams(window.location.search);
    const stripeConnectParam = params.get("stripe_connect");
    const tabParam = params.get("tab");
    const coachIdParam = params.get("coachId");

    if (
      tabParam === "payments" ||
      stripeConnectParam === "return" ||
      stripeConnectParam === "refresh"
    ) {
      setCoachTab("payments");
      setViewMode("coach");
    }

    if (coachIdParam && authRole === "admin") {
      setSelectedCoachId(coachIdParam);
    }

    if (stripeConnectParam !== "return" && stripeConnectParam !== "refresh") {
      return;
    }

    handledStripeReturnRef.current = true;
    const targetCoachId = coachIdParam || linkedCoachId || selectedCoachId;

    authFetch(
      `/api/stripe/connect/onboarding?coachId=${encodeURIComponent(
        targetCoachId
      )}`
    )
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setStripeConnectError(
            data.error || "Could not refresh Stripe Connect status."
          );
          return;
        }
        await loadAll();
        if (data.stripe_charges_enabled && data.stripe_payouts_enabled) {
          setStripeConnectMsg(
            "Stripe Connect is active — online card & Apple Pay payouts are enabled!"
          );
        } else if (stripeConnectParam === "refresh") {
          setStripeConnectMsg(
            "Stripe onboarding link refreshed — click Set Up Payouts (Stripe) to continue."
          );
        } else {
          setStripeConnectMsg(
            "Stripe onboarding progress synced — finish any remaining verification steps in Stripe to activate payouts."
          );
        }
      })
      .catch(() => {
        setStripeConnectError("Network error syncing Stripe Connect status.");
      })
      .finally(() => {
        window.history.replaceState({}, "", "/dashboard?view=coach");
      });
  }, [authChecked, authRole, linkedCoachId, selectedCoachId]);
  const [billingPortalLoading, setBillingPortalLoading] = useState(false);
  const [billingPortalMsg, setBillingPortalMsg] = useState<string | null>(null);
  const [billingPortalError, setBillingPortalError] = useState<string | null>(
    null
  );
  const [togglingProOverride, setTogglingProOverride] = useState(false);
  const [expandedBookingActionsId, setExpandedBookingActionsId] = useState<
    string | null
  >(null);
  const [showAddLessonForm, setShowAddLessonForm] = useState(false);
  const [availabilitySubTab, setAvailabilitySubTab] = useState<
    "weekly" | "timeoff" | "calendar" | "events"
  >("weekly");
  const [showAddTimeBlockForm, setShowAddTimeBlockForm] = useState(false);
  const [openProfileSections, setOpenProfileSections] = useState({
    publicProfile: true,
    bookingRules: true,
    payment: true,
    notifications: true,
  });

  // Coach Weekly Availability Builder State
  const [newRuleDay, setNewRuleDay] = useState<number>(2);
  const [newRuleStart, setNewRuleStart] = useState<string>("16:00");
  const [newRuleEnd, setNewRuleEnd] = useState<string>("20:00");
  const [newRuleLocationId, setNewRuleLocationId] = useState<string>(
    LOCATIONS[0].id
  );
  const [newRuleSkills, setNewRuleSkills] = useState<SkillCategory[]>([
    "Coed Stunting",
    "Tumbling",
  ]);
  const [customGym, setCustomGym] = useState({
    name: "",
    streetAddress: "",
    city: "",
    state: "",
    zip: "",
    waiverNote: "",
  });
  const [customGymError, setCustomGymError] = useState<string | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleSavedMsg, setScheduleSavedMsg] = useState<string | null>(null);
  const [scheduleErrorMsg, setScheduleErrorMsg] = useState<string | null>(null);
  const [editingRuleIdx, setEditingRuleIdx] = useState<number | null>(null);
  const [editRuleForm, setEditRuleForm] = useState<{
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    locationId: string;
    skills: SkillCategory[];
  }>({
    dayOfWeek: 2,
    startTime: "16:00",
    endTime: "20:00",
    locationId: LOCATIONS[0].id,
    skills: [],
  });
  const [copiedFeed, setCopiedFeed] = useState(false);
  const [blockDateInput, setBlockDateInput] = useState("");
  const [blockReasonInput, setBlockReasonInput] = useState("");
  const [savingBlock, setSavingBlock] = useState(false);
  const [externalIcsInput, setExternalIcsInput] = useState("");
  const [savingExternalIcs, setSavingExternalIcs] = useState(false);
  const [externalIcsSavedMsg, setExternalIcsSavedMsg] = useState<string | null>(
    null
  );
  const [externalIcsErrorMsg, setExternalIcsErrorMsg] = useState<string | null>(
    null
  );
  const [calendarConflicts, setCalendarConflicts] = useState<
    Array<{
      date: string;
      startMin: number;
      endMin: number;
      allDay: boolean;
      summary: string;
    }>
  >([]);
  const [loadingCalendarConflicts, setLoadingCalendarConflicts] =
    useState(false);
  const [calendarConflictsError, setCalendarConflictsError] = useState<
    string | null
  >(null);
  const [showCalGuide, setShowCalGuide] = useState(false);
  const [showExportCalGuide, setShowExportCalGuide] = useState(false);
  const [subscribedCalendars, setSubscribedCalendars] = useState<{
    apple?: boolean;
    google?: boolean;
  }>({});

  // Coach Custom Lesson & Pricing Builder State
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonForm, setLessonForm] = useState({
    title: "",
    category: "Tumbling" as SkillCategory,
    subcategory: "Level 4",
    shortDescription: "",
    duration1: 45,
    price1: "",
    enableOption2: false,
    duration2: 60,
    price2: "",
  });
  const [savingLesson, setSavingLesson] = useState(false);
  const [lessonSavedMsg, setLessonSavedMsg] = useState<string | null>(null);
  const [lessonErrorMsg, setLessonErrorMsg] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [bRes, iRes, jRes, cRes, lRes, aRes, eRes] = await Promise.all([
        authFetch("/api/bookings"),
        fetch("/api/importer"),
        authFetch("/api/join"),
        authFetch("/api/coaches"),
        fetch("/api/locations"),
        fetch("/api/analytics"),
        authFetch("/api/events"),
      ]);
      const [bData, iData, jData, cData, lData, aData, eData] = await Promise.all([
        bRes.ok ? bRes.json() : { bookings: [] },
        iRes.json(),
        jRes.ok ? jRes.json() : { submissions: [] },
        cRes.ok ? cRes.json() : { coaches: [] },
        lRes.json(),
        aRes.json(),
        eRes.ok ? eRes.json() : { events: [] },
      ]);
      setBookings(bData.bookings || []);
      setSources(iData.sources || []);
      setListings(iData.listings || []);
      setSubmissions(jData.submissions || []);
      setPopupEvents(Array.isArray(eData?.events) ? eData.events : []);
      setOutboundClicks30d(Number(aData?.outboundClicks30d) || 0);
      setUnmetSearches(
        Array.isArray(aData?.unmetSearches) ? aData.unmetSearches : []
      );
      if (Array.isArray(cData.coaches) && cData.coaches.length > 0) {
        setCoaches(cData.coaches);
      }
      if (Array.isArray(lData.locations) && lData.locations.length > 0) {
        setLocations(lData.locations);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      // Allow preview access ONLY in local development; never in production builds
      setAuthRole(process.env.NODE_ENV === "production" ? "guest" : "admin");
      setAuthChecked(true);
      return;
    }

    async function resolveSession(
      user: {
        id: string;
        email?: string;
        user_metadata?: Record<string, string>;
      } | null
    ) {
      if (!user) {
        setAuthRole("guest");
        setAuthEmail(null);
        setLinkedCoachId(null);
        setAuthChecked(true);
        return;
      }

      const email = user.email || "";
      setAuthEmail(email);
      const matchedCoach = getLinkedCoachIdForEmail(email);
      setLinkedCoachId(matchedCoach);

      if (isOwnerAdminEmail(email)) {
        setAuthRole("admin");
        if (matchedCoach) setSelectedCoachId(matchedCoach);
        if (
          typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("view") === "coach"
        ) {
          setViewMode("coach");
        }
        setAuthChecked(true);
        return;
      }

      let dbRole = user.user_metadata?.role || "parent";
      try {
        const { data: prof } = await supabase!
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();
        if (prof?.role) dbRole = prof.role;
      } catch {
        // fallback to metadata role
      }

      if (dbRole === "admin") {
        setAuthRole("admin");
      } else if (dbRole === "coach") {
        setAuthRole("coach");
        setViewMode("coach");
        if (matchedCoach) setSelectedCoachId(matchedCoach);
      } else if (dbRole === "gym") {
        setAuthRole("gym");
      } else {
        setAuthRole("parent");
      }
      setAuthChecked(true);
    }

    supabase.auth.getSession().then(({ data }) => {
      resolveSession(data.session?.user ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      resolveSession(session?.user ?? null);
      if (session?.user) {
        authFetch("/api/bookings")
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (Array.isArray(d?.bookings)) setBookings(d.bookings);
          })
          .catch(() => {});
      } else {
        setBookings([]);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  // Auto-match any signed-in coach to their live coach profile by email
  useEffect(() => {
    if (!authEmail || coaches.length === 0) return;
    const normalized = authEmail.trim().toLowerCase();
    const byEmail = coaches.find(
      (c) => c.email.trim().toLowerCase() === normalized
    );
    if (byEmail) {
      setLinkedCoachId(byEmail.id);
      if (authRole === "coach") {
        setSelectedCoachId(byEmail.id);
      }
    }
  }, [authEmail, authRole, coaches]);

  const activeCoach =
    coaches.find((c) => c.id === selectedCoachId) || coaches[0];

  // Only reset form & saved banners when switching to a different coach ID
  // (NOT when saving edits to the same coach — keeps the green "Saved!" banner visible!)
  useEffect(() => {
    if (!activeCoach) return;
    setProfileForm({
      photoUrl: activeCoach.photoUrl || "",
      headline: activeCoach.headline || "",
      bio: activeCoach.bio || "",
      city: activeCoach.city || "",
      state: activeCoach.state || "",
      email: activeCoach.email || "",
      instagram: activeCoach.instagram || "",
      externalBookingUrl: activeCoach.externalBookingUrl || "",
      certifications: (activeCoach.certifications || []).join(", "),
      specialties: (activeCoach.specialties || []).join(", "),
      paymentMethods: activeCoach.paymentMethods || ["Venmo", "Zelle", "Cash at Lesson"],
      paymentInstructions: activeCoach.paymentInstructions || "",
      cancellationPolicy: activeCoach.cancellationPolicy || "",
      leadTimeHours: activeCoach.leadTimeHours ?? 12,
      replyToEmail: activeCoach.replyToEmail || activeCoach.email || "",
      notificationSettings: {
        ...DEFAULT_NOTIFICATION_SETTINGS,
        ...(activeCoach.notificationSettings || {}),
      },
    });
    setExternalIcsInput(activeCoach.externalCalendarIcsUrl || "");
    try {
      const raw = window.localStorage.getItem(
        `cheersphere_cal_sub_${activeCoach.id}`
      );
      setSubscribedCalendars(raw ? JSON.parse(raw) : {});
    } catch {
      setSubscribedCalendars({});
    }
    const firstCoachGym = activeCoach.locationIds?.[0] || LOCATIONS[0].id;
    setNewRuleLocationId(firstCoachGym);
    // Clear any unsaved schedule/lesson edit drafts so edits never follow an admin to another coach
    setEditingRuleIdx(null);
    setEditingLessonId(null);
    setScheduleErrorMsg(null);
    setProfileSavedMsg(null);
    setPaymentsSavedMsg(null);
    setNotificationsSavedMsg(null);
    setNotificationsErrorMsg(null);
    setRefundToastMsg(null);
    setStripeConnectMsg(null);
    setStripeConnectError(null);
    setBillingPortalMsg(null);
    setBillingPortalError(null);
    setScheduleSavedMsg(null);
    setExternalIcsSavedMsg(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCoach?.id]);

  const coachBookings = useMemo(
    () =>
      bookings
        .filter((b) => b.coachId === selectedCoachId)
        .sort((a, b) => {
          // Confirmed sessions first, cancelled at the bottom
          if (a.status !== b.status) {
            return a.status === "confirmed" ? -1 : 1;
          }
          const dateCmp = a.date.localeCompare(b.date);
          if (dateCmp !== 0) return dateCmp;
          return a.startTime.localeCompare(b.startTime);
        }),
    [bookings, selectedCoachId]
  );

  const coachStats = useMemo(() => {
    const confirmed = coachBookings.filter((b) => b.status === "confirmed");
    const totalHours = (
      confirmed.reduce((sum, b) => sum + b.durationMinutes, 0) / 60
    ).toFixed(1);
    const paidDirectlyCents = confirmed
      .filter((b) => b.paidDirectly)
      .reduce((sum, b) => sum + b.priceCents, 0);
    const dueAtLessonCents = confirmed
      .filter((b) => !b.paidDirectly)
      .reduce((sum, b) => sum + b.priceCents, 0);
    return {
      confirmedCount: confirmed.length,
      totalHours,
      paidDirectlyCents,
      dueAtLessonCents,
    };
  }, [coachBookings]);

  const adminStats = useMemo(() => {
    const publishedExternal = listings.filter(
      (l) => l.status === "published"
    ).length;
    const confirmedReservations = bookings.filter(
      (b) => b.status === "confirmed"
    ).length;
    const estimatedGmvCents = bookings
      .filter((b) => b.status === "confirmed")
      .reduce((sum, b) => sum + b.priceCents, 0);
    return {
      gymCount: sources.length,
      coachCount: coaches.length,
      totalOfferings: SERVICES.length + publishedExternal,
      publishedExternal,
      confirmedReservations,
      estimatedGmvCents,
      outboundClicks30d,
    };
  }, [sources, listings, bookings, coaches, outboundClicks30d]);

  async function handleTogglePaid(id: string) {
    const res = await authFetch(`/api/bookings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_paid" }),
    });
    if (res.ok) {
      const data = await res.json();
      setBookings((prev) =>
        prev.map((b) => (b.id === id ? data.booking : b))
      );
    }
  }

  async function handleToggleFlag(id: string) {
    const res = await authFetch(`/api/bookings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_flag",
        note: "Flagged unpaid / no-show by coach",
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setBookings((prev) =>
        prev.map((b) => (b.id === id ? data.booking : b))
      );
    }
  }

  function handleCoachPhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = Math.max(0, (img.height - minDim) * 0.2);
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
          setProfileForm((p) => ({ ...p, photoUrl: dataUrl }));
        }
        setUploadingPhoto(false);
      };
      img.onerror = () => setUploadingPhoto(false);
      img.src = String(reader.result || "");
    };
    reader.onerror = () => setUploadingPhoto(false);
    reader.readAsDataURL(file);
  }

  async function handleSaveCoachProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSavedMsg(null);
    try {
      const res = await authFetch("/api/coaches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCoach.id,
          photoUrl: profileForm.photoUrl.trim(),
          headline: profileForm.headline.trim(),
          bio: profileForm.bio.trim(),
          city: profileForm.city.trim(),
          state: profileForm.state.trim(),
          email: profileForm.email.trim(),
          instagram: profileForm.instagram.trim(),
          externalBookingUrl: profileForm.externalBookingUrl.trim() || "",
          certifications: profileForm.certifications
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          specialties: profileForm.specialties
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          paymentMethods: profileForm.paymentMethods,
          paymentInstructions: profileForm.paymentInstructions.trim(),
          cancellationPolicy: CANCELLATION_POLICY.shortSummary,
          leadTimeHours: Number(profileForm.leadTimeHours) || 12,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCoaches((prev) =>
          prev.map((c) => (c.id === activeCoach.id ? data.coach : c))
        );
        setProfileSavedMsg(
          "Saved! Your public coach profile and booking rules are updated."
        );
      }
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSavePaymentInstructions() {
    setSavingPayments(true);
    setPaymentsSavedMsg(null);
    try {
      const res = await authFetch("/api/coaches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCoach.id,
          paymentMethods: profileForm.paymentMethods,
          paymentInstructions: profileForm.paymentInstructions.trim(),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCoaches((prev) =>
          prev.map((c) => (c.id === activeCoach.id ? data.coach : c))
        );
        setPaymentsSavedMsg(
          "Saved! Direct payment instructions are updated for future bookings."
        );
      }
    } finally {
      setSavingPayments(false);
    }
  }

  async function handleSaveNotificationSettings() {
    setSavingNotifications(true);
    setNotificationsSavedMsg(null);
    setNotificationsErrorMsg(null);
    try {
      const res = await authFetch("/api/coaches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCoach.id,
          replyToEmail: profileForm.replyToEmail.trim() || activeCoach.email,
          notificationSettings: profileForm.notificationSettings,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotificationsErrorMsg(
          data.error || "Could not save notification preferences."
        );
        return;
      }
      setCoaches((prev) =>
        prev.map((c) => (c.id === activeCoach.id ? data.coach : c))
      );
      setNotificationsSavedMsg(
        "Saved! Automated booking email preferences updated."
      );
    } finally {
      setSavingNotifications(false);
    }
  }

  async function handleStripeConnectOnboarding() {
    setStripeConnectLoading(true);
    setStripeConnectMsg(null);
    setStripeConnectError(null);
    try {
      const res = await authFetch("/api/stripe/connect/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coachId: activeCoach.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStripeConnectError(
          data.error || "Could not start Stripe Connect setup."
        );
        return;
      }
      if (data.url && typeof data.url === "string") {
        window.location.href = data.url;
        return;
      }
      setStripeConnectMsg(
        data.message || "Stripe Connect coming soon — pilot setup in progress."
      );
    } catch {
      setStripeConnectError("Network error contacting Stripe Connect stub.");
    } finally {
      setStripeConnectLoading(false);
    }
  }

  async function handleOpenBillingPortal() {
    setBillingPortalLoading(true);
    setBillingPortalMsg(null);
    setBillingPortalError(null);
    try {
      const res = await authFetch("/api/stripe/billing/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coachId: activeCoach.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBillingPortalError(
          data.error || "Could not open Stripe Billing Portal."
        );
        return;
      }
      if (data.url && typeof data.url === "string") {
        window.location.href = data.url;
        return;
      }
      setBillingPortalMsg(
        data.message ||
          "Stripe Billing Portal coming soon — subscription management is being wired up."
      );
    } catch {
      setBillingPortalError("Network error contacting billing portal stub.");
    } finally {
      setBillingPortalLoading(false);
    }
  }

  function handleRefundStub(athleteName: string) {
    setRefundToastMsg(
      `Stripe refunds coming soon — refund for ${athleteName} will process automatically once Stripe Connect is active.`
    );
    setTimeout(() => {
      setRefundToastMsg((curr) =>
        curr && curr.includes(athleteName) ? null : curr
      );
    }, 6000);
  }

  async function handleAddScheduleRule(e: React.FormEvent) {
    e.preventDefault();
    const startMin = timeStrToMinutes(newRuleStart);
    const endMin = timeStrToMinutes(newRuleEnd);
    if (endMin <= startMin) return;

    setScheduleSavedMsg(null);
    setScheduleErrorMsg(null);
    setCustomGymError(null);

    // Prevent duplicate or overlapping availability blocks on the same day
    const overlappingRule = (activeCoach.schedule || []).find((existing) => {
      if (existing.dayOfWeek !== newRuleDay) return false;
      const exStart = timeStrToMinutes(
        ruleToTime24(existing.startHour, existing.startTime)
      );
      const exEnd = timeStrToMinutes(
        ruleToTime24(existing.endHour, existing.endTime)
      );
      return startMin < exEnd && endMin > exStart;
    });
    if (overlappingRule) {
      setScheduleErrorMsg(
        `You already have an availability block on ${DAY_NAMES[newRuleDay]} (${formatTime12h(
          ruleToTime24(overlappingRule.startHour, overlappingRule.startTime)
        )} – ${formatTime12h(
          ruleToTime24(overlappingRule.endHour, overlappingRule.endTime)
        )}). Click "Edit" on that block instead of adding a duplicate.`
      );
      return;
    }

    const validSkills = newRuleSkills.filter((sk) =>
      coachPricedCategories.includes(sk)
    );
    if (coachPricedCategories.length === 0) {
      setScheduleErrorMsg(
        "Please add at least one lesson with a price in 'My Lessons & Pricing' before adding availability."
      );
      return;
    }

    setSavingSchedule(true);

    try {
      let resolvedLocationId = newRuleLocationId;

      if (newRuleLocationId === "__custom__") {
        if (
          !customGym.name.trim() ||
          !customGym.streetAddress.trim() ||
          !customGym.city.trim() ||
          !customGym.state.trim()
        ) {
          setCustomGymError(
            "Please enter the gym name, street address, city, and state so parents know where to go."
          );
          setSavingSchedule(false);
          return;
        }

        const locRes = await authFetch("/api/locations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...customGym,
            coachId: activeCoach.id,
          }),
        });
        const locData = await locRes.json();
        if (!locRes.ok || !locData.location) {
          setCustomGymError(
            locData.error || "Unable to save custom gym location."
          );
          setSavingSchedule(false);
          return;
        }
        resolvedLocationId = locData.location.id;
        setLocations((prev) => [...prev, locData.location]);
        setNewRuleLocationId(resolvedLocationId);
        setCustomGym({
          name: "",
          streetAddress: "",
          city: "",
          state: "",
          zip: "",
          waiverNote: "",
        });
      }

      const nextSchedule: CoachScheduleRule[] = [
        ...(activeCoach.schedule || []),
        {
          dayOfWeek: newRuleDay,
          startHour: Number((startMin / 60).toFixed(4)),
          endHour: Number((endMin / 60).toFixed(4)),
          startTime: newRuleStart,
          endTime: newRuleEnd,
          locationId: resolvedLocationId,
          skills: validSkills.length > 0 ? validSkills : coachPricedCategories,
        },
      ];
      const nextLocationIds =
        resolvedLocationId === "__any__"
          ? activeCoach.locationIds || []
          : Array.from(
              new Set([...(activeCoach.locationIds || []), resolvedLocationId])
            );

      const res = await authFetch("/api/coaches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCoach.id,
          schedule: nextSchedule,
          locationIds: nextLocationIds,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCoaches((prev) =>
          prev.map((c) => (c.id === activeCoach.id ? data.coach : c))
        );
        setScheduleSavedMsg(
          "Availability block added! Parents can now book this location and address on /book."
        );
      }
    } finally {
      setSavingSchedule(false);
    }
  }

  function startEditScheduleRule(idx: number, rule: CoachScheduleRule) {
    setEditingRuleIdx(idx);
    setScheduleSavedMsg(null);
    setEditRuleForm({
      dayOfWeek: rule.dayOfWeek,
      startTime: ruleToTime24(rule.startHour, rule.startTime),
      endTime: ruleToTime24(rule.endHour, rule.endTime),
      locationId: rule.locationId,
      skills: rule.skills ? [...rule.skills] : [],
    });
  }

  async function handleSaveEditScheduleRule(idx: number) {
    const startMin = timeStrToMinutes(editRuleForm.startTime);
    const endMin = timeStrToMinutes(editRuleForm.endTime);
    if (endMin <= startMin) return;

    setScheduleSavedMsg(null);
    setScheduleErrorMsg(null);

    // Prevent editing a block into a time window that overlaps another block on the same day
    const overlappingRule = (activeCoach.schedule || []).find(
      (existing, i) => {
        if (i === idx || existing.dayOfWeek !== editRuleForm.dayOfWeek)
          return false;
        const exStart = timeStrToMinutes(
          ruleToTime24(existing.startHour, existing.startTime)
        );
        const exEnd = timeStrToMinutes(
          ruleToTime24(existing.endHour, existing.endTime)
        );
        return startMin < exEnd && endMin > exStart;
      }
    );
    if (overlappingRule) {
      setScheduleErrorMsg(
        `That time overlaps another ${DAY_NAMES[editRuleForm.dayOfWeek]} block (${formatTime12h(
          ruleToTime24(overlappingRule.startHour, overlappingRule.startTime)
        )} – ${formatTime12h(
          ruleToTime24(overlappingRule.endHour, overlappingRule.endTime)
        )}). Remove the duplicate or adjust the times.`
      );
      return;
    }

    const validEditSkills = editRuleForm.skills.filter((sk) =>
      coachPricedCategories.includes(sk)
    );

    setSavingSchedule(true);
    const nextSchedule = (activeCoach.schedule || []).map((rule, i) =>
      i === idx
        ? {
            dayOfWeek: editRuleForm.dayOfWeek,
            startHour: Number((startMin / 60).toFixed(4)),
            endHour: Number((endMin / 60).toFixed(4)),
            startTime: editRuleForm.startTime,
            endTime: editRuleForm.endTime,
            locationId: editRuleForm.locationId,
            skills:
              validEditSkills.length > 0
                ? validEditSkills
                : coachPricedCategories,
          }
        : rule
    );
    try {
      const res = await authFetch("/api/coaches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCoach.id,
          schedule: nextSchedule,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCoaches((prev) =>
          prev.map((c) => (c.id === activeCoach.id ? data.coach : c))
        );
        setEditingRuleIdx(null);
        setScheduleSavedMsg("Availability block updated!");
      }
    } finally {
      setSavingSchedule(false);
    }
  }

  async function handleRemoveScheduleRule(index: number) {
    setSavingSchedule(true);
    setScheduleSavedMsg(null);
    const nextSchedule = (activeCoach.schedule || []).filter(
      (_, i) => i !== index
    );
    try {
      const res = await authFetch("/api/coaches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCoach.id,
          schedule: nextSchedule,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCoaches((prev) =>
          prev.map((c) => (c.id === activeCoach.id ? data.coach : c))
        );
        setScheduleSavedMsg("Availability block removed.");
      }
    } finally {
      setSavingSchedule(false);
    }
  }

  // Coach Reschedule / Move Booking state
  const [reschedulingBookingId, setReschedulingBookingId] = useState<
    string | null
  >(null);
  const [codeHelpBookingId, setCodeHelpBookingId] = useState<string | null>(
    null
  );
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("");
  const [rescheduleServiceOptionKey, setRescheduleServiceOptionKey] =
    useState("");
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [savingReschedule, setSavingReschedule] = useState(false);

  function getBookingCoachServices(coachId: string): Service[] {
    const coach = coaches.find((c) => c.id === coachId);
    if (coach && Array.isArray(coach.customServices)) {
      return coach.customServices;
    }
    return getServicesByCoach(coachId);
  }

  async function handleRescheduleBooking(bookingId: string) {
    if (!rescheduleDate || !rescheduleTime) return;
    setSavingReschedule(true);
    setRescheduleError(null);
    const [serviceId, optionId] = rescheduleServiceOptionKey
      ? rescheduleServiceOptionKey.split("::")
      : ["", ""];
    try {
      const res = await authFetch(`/api/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reschedule",
          date: rescheduleDate,
          startTime: rescheduleTime,
          ...(serviceId ? { serviceId, optionId } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.booking) {
        setBookings((prev) =>
          prev.map((b) => (b.id === bookingId ? data.booking : b))
        );
        setReschedulingBookingId(null);
        setRescheduleError(null);
        setRefundToastMsg("Lesson updated and family notified.");
      } else {
        setRescheduleError(data.error || "Could not update booking.");
      }
    } catch {
      setRescheduleError("Could not update booking.");
    } finally {
      setSavingReschedule(false);
    }
  }

  async function handleToggleAdminProOverride() {
    if (!activeCoach) return;
    setTogglingProOverride(true);
    try {
      const nextVal = !activeCoach.pro_override;
      const res = await authFetch("/api/coaches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCoach.id,
          pro_override: nextVal,
        }),
      });
      if (res.ok) {
        await loadAll();
        setRefundToastMsg(
          nextVal
            ? `Granted complimentary Pro access to ${activeCoach.name}.`
            : `Revoked complimentary Pro override for ${activeCoach.name}.`
        );
      }
    } finally {
      setTogglingProOverride(false);
    }
  }

  async function handleCancelBooking(
    id: string,
    cancelMode: "parent_cancel" | "coach_refund_stub" = "parent_cancel"
  ) {
    const res = await authFetch(`/api/bookings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", cancelMode }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setCancellingBookingId(null);
      setRefundToastMsg(
        data.cancelMessage ||
          data.refundStubMessage ||
          (cancelMode === "coach_refund_stub"
            ? "Coach cancellation recorded."
            : "Booking cancelled.")
      );
      loadAll();
    }
  }

  async function loadCalendarConflicts(coachId: string, refresh = false) {
    setLoadingCalendarConflicts(true);
    setCalendarConflictsError(null);
    try {
      const res = await authFetch(
        `/api/coaches/${encodeURIComponent(coachId)}/calendar-conflicts${
          refresh ? "?refresh=1" : ""
        }`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCalendarConflictsError(
          data.error || "Could not check calendar conflicts right now."
        );
        return;
      }
      setCalendarConflicts(
        Array.isArray(data.weeklyConflicts) ? data.weeklyConflicts : []
      );
    } catch {
      setCalendarConflictsError("Could not reach your calendar feed right now.");
    } finally {
      setLoadingCalendarConflicts(false);
    }
  }

  useEffect(() => {
    if (
      coachTab !== "schedule" ||
      availabilitySubTab !== "calendar" ||
      !activeCoach?.id
    ) {
      return;
    }
    if (!activeCoach.externalCalendarIcsUrl) {
      setCalendarConflicts([]);
      setCalendarConflictsError(null);
      return;
    }
    loadCalendarConflicts(activeCoach.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    coachTab,
    availabilitySubTab,
    activeCoach?.id,
    activeCoach?.externalCalendarIcsUrl,
  ]);

  async function handleSaveExternalCalendarIcs(e: React.FormEvent) {
    e.preventDefault();
    setSavingExternalIcs(true);
    setExternalIcsSavedMsg(null);
    setExternalIcsErrorMsg(null);
    try {
      const res = await authFetch("/api/coaches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCoach.id,
          externalCalendarIcsUrl: externalIcsInput.trim() || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setExternalIcsErrorMsg(
          data.error ||
            "Could not save calendar link. Make sure you copied the Secret iCal (.ics) address."
        );
        return;
      }
      setCoaches((prev) =>
        prev.map((c) => (c.id === activeCoach.id ? data.coach : c))
      );
      if (externalIcsInput.trim()) {
        const count = data.calendarVerification?.upcomingBusyCount ?? 0;
        setExternalIcsSavedMsg(
          `Connected & verified! Found ${count} upcoming busy ${
            count === 1 ? "event" : "events"
          } that will block overlapping weekly hours (Pop-Up Clinics stay open and warn you).`
        );
        loadCalendarConflicts(activeCoach.id, true);
      } else {
        setCalendarConflicts([]);
        setCalendarConflictsError(null);
        setExternalIcsSavedMsg("Google Calendar auto-blocking disconnected.");
      }
    } catch {
      setExternalIcsErrorMsg(
        "Network error saving calendar sync. Please try again."
      );
    } finally {
      setSavingExternalIcs(false);
    }
  }

  function markCalendarSubscribed(type: "apple" | "google") {
    setSubscribedCalendars((prev) => {
      const next = { ...prev, [type]: true };
      try {
        window.localStorage.setItem(
          `cheersphere_cal_sub_${activeCoach.id}`,
          JSON.stringify(next)
        );
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function handleCopyCalendarFeed() {
    const feedUrl = `${window.location.origin}/api/coaches/${activeCoach.slug}/calendar.ics`;
    navigator.clipboard?.writeText(feedUrl).catch(() => {});
    markCalendarSubscribed("google");
    setCopiedFeed(true);
    setTimeout(() => setCopiedFeed(false), 2400);
  }

  function handleSubscribeAppleCalendar() {
    markCalendarSubscribed("apple");
    const hostPath = `${window.location.host}/api/coaches/${activeCoach.slug}/calendar.ics`;
    window.location.href = `webcal://${hostPath}`;
  }

  async function handleAddBlockedDate(e: React.FormEvent) {
    e.preventDefault();
    if (!blockDateInput) return;
    setSavingBlock(true);
    const existing = activeCoach.blockedDates || [];
    const filtered = existing.filter((b) => b.date !== blockDateInput);
    const nextBlocked = [
      ...filtered,
      {
        date: blockDateInput,
        reason: blockReasonInput.trim() || "Time off / unavailable",
      },
    ].sort((a, b) => a.date.localeCompare(b.date));

    try {
      const res = await authFetch("/api/coaches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCoach.id,
          blockedDates: nextBlocked,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCoaches((prev) =>
          prev.map((c) => (c.id === activeCoach.id ? data.coach : c))
        );
        setBlockDateInput("");
        setBlockReasonInput("");
      }
    } finally {
      setSavingBlock(false);
    }
  }

  async function handleRemoveBlockedDate(dateToRemove: string) {
    setSavingBlock(true);
    const nextBlocked = (activeCoach.blockedDates || []).filter(
      (b) => b.date !== dateToRemove
    );
    try {
      const res = await authFetch("/api/coaches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCoach.id,
          blockedDates: nextBlocked,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCoaches((prev) =>
          prev.map((c) => (c.id === activeCoach.id ? data.coach : c))
        );
      }
    } finally {
      setSavingBlock(false);
    }
  }

  const activeCoachServices = useMemo(() => {
    if (!activeCoach) return [];
    if (Array.isArray(activeCoach.customServices)) {
      return activeCoach.customServices;
    }
    return getServicesByCoach(activeCoach.id);
  }, [activeCoach]);

  // Only allow selecting skill categories the coach has actually set prices for!
  const coachPricedCategories = useMemo<SkillCategory[]>(() => {
    const priced = activeCoachServices
      .filter((s) => s.options?.some((o) => o.priceCents > 0))
      .map((s) => s.category);
    return Array.from(new Set(priced));
  }, [activeCoachServices]);

  useEffect(() => {
    setNewRuleSkills((prev) => {
      const valid = prev.filter((sk) => coachPricedCategories.includes(sk));
      return valid.length > 0 ? valid : coachPricedCategories;
    });
  }, [coachPricedCategories]);

  const scheduleSectionRef = useRef<HTMLDivElement>(null);
  const lessonFormRef = useRef<HTMLFormElement>(null);

  function startEditLessonOffering(svc: Service) {
    const opt1 = svc.options[0];
    const opt2 = svc.options[1];
    setShowAddLessonForm(false);
    setEditingLessonId(svc.id);
    setLessonSavedMsg(null);
    setLessonErrorMsg(null);
    setLessonForm({
      title: svc.title,
      category: svc.category,
      subcategory: svc.subcategory || "",
      shortDescription: svc.shortDescription || "",
      duration1: opt1?.durationMinutes || 45,
      price1: opt1 ? String(Math.round(opt1.priceCents / 100)) : "",
      enableOption2: Boolean(opt2),
      duration2: opt2?.durationMinutes || 60,
      price2: opt2 ? String(Math.round(opt2.priceCents / 100)) : "",
    });
  }

  async function handleAddLessonOffering(e: React.FormEvent) {
    e.preventDefault();
    setLessonSavedMsg(null);
    setLessonErrorMsg(null);

    if (!lessonForm.title.trim()) {
      setLessonErrorMsg("Please enter a lesson title.");
      return;
    }

    const parsedPrice1 = Number(lessonForm.price1);
    if (!lessonForm.price1.trim() || Number.isNaN(parsedPrice1) || parsedPrice1 < 5) {
      setLessonErrorMsg("Please enter a valid price (at least $5) — price cannot be left blank.");
      return;
    }

    const parsedPrice2 = Number(lessonForm.price2);
    if (
      lessonForm.enableOption2 &&
      (!lessonForm.price2.trim() || Number.isNaN(parsedPrice2) || parsedPrice2 < 5)
    ) {
      setLessonErrorMsg("Please enter a valid 2nd option price (at least $5) or uncheck the 2nd option.");
      return;
    }

    setSavingLesson(true);

    const slugBase = lessonForm.title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 32);
    const svcId =
      editingLessonId ||
      `svc_${activeCoach.id}_${slugBase}_${Date.now().toString(36).slice(-4)}`;

    const options = [
      {
        id: `${svcId}_opt1`,
        durationMinutes: Number(lessonForm.duration1) || 60,
        priceCents: Math.round(parsedPrice1 * 100),
        label: `${Number(lessonForm.duration1) || 60}-Minute Private`,
        popular: true,
      },
      ...(lessonForm.enableOption2
        ? [
            {
              id: `${svcId}_opt2`,
              durationMinutes: Number(lessonForm.duration2) || 90,
              priceCents: Math.round(parsedPrice2 * 100),
              label: `${Number(lessonForm.duration2) || 90}-Minute Extended`,
            },
          ]
        : []),
    ];

    const builtService: Service = {
      id: svcId,
      slug: svcId,
      coachId: activeCoach.id,
      title: lessonForm.title.trim(),
      category: lessonForm.category,
      subcategory: lessonForm.subcategory || undefined,
      shortDescription:
        lessonForm.shortDescription.trim() ||
        `1-on-1 ${lessonForm.category.toLowerCase()} training (${lessonForm.subcategory || "All Levels"}) with ${activeCoach.name}.`,
      description:
        lessonForm.shortDescription.trim() ||
        `Customized ${lessonForm.category.toLowerCase()} private lesson tailored to your athlete's current skill progression.`,
      highlights: [
        `${lessonForm.category}${lessonForm.subcategory ? ` · ${lessonForm.subcategory}` : ""}`,
        "Direct-to-coach payment (Venmo, Zelle, or Cash)",
        "1-on-1 personalized drills and progression plan",
      ],
      level: "All Levels",
      ageRange: "Ages 6–22",
      locationIds:
        activeCoach.locationIds && activeCoach.locationIds.length > 0
          ? activeCoach.locationIds
          : [LOCATIONS[0].id],
      options,
    };

    const nextServices = editingLessonId
      ? activeCoachServices.map((s) =>
          s.id === editingLessonId ? builtService : s
        )
      : [...activeCoachServices, builtService];
    try {
      const res = await authFetch("/api/coaches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCoach.id,
          customServices: nextServices,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCoaches((prev) =>
          prev.map((c) => (c.id === activeCoach.id ? data.coach : c))
        );
        const wasEditing = Boolean(editingLessonId);
        setEditingLessonId(null);
        setShowAddLessonForm(false);
        setLessonForm((f) => ({
          ...f,
          title: "",
          shortDescription: "",
          price1: "",
          price2: "",
          enableOption2: false,
        }));
        setLessonSavedMsg(
          wasEditing
            ? `Updated "${builtService.title}"! Changes are live immediately.`
            : `Saved "${builtService.title}"! Live immediately on /coaches and /book.`
        );
      }
    } finally {
      setSavingLesson(false);
    }
  }

  async function handleRemoveLessonOffering(serviceIdToRemove: string) {
    setSavingLesson(true);
    setLessonSavedMsg(null);
    const nextServices = activeCoachServices.filter(
      (s) => s.id !== serviceIdToRemove
    );
    try {
      const res = await authFetch("/api/coaches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCoach.id,
          customServices: nextServices,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCoaches((prev) =>
          prev.map((c) => (c.id === activeCoach.id ? data.coach : c))
        );
        setLessonSavedMsg("Lesson removed.");
      }
    } finally {
      setSavingLesson(false);
    }
  }

  function handleCopyBioLink() {
    const url = `${window.location.origin}/coaches/${activeCoach.slug}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }

  const isAdmin = authRole === "admin";
  const effectiveViewMode = isAdmin ? viewMode : "coach";

  if (!authChecked) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center text-sm text-slate-500">
        Verifying your CheerSphere account...
      </div>
    );
  }

  if (authRole !== "admin" && authRole !== "coach") {
    return (
      <div className="max-w-lg mx-auto px-4 py-20">
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-elevated p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-display font-extrabold text-2xl text-slate-900">
            Coach &amp; Admin Hub
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {authEmail
              ? `You're currently signed in as ${authEmail} (${authRole}). This dashboard is restricted to CheerSphere Coaches and Admins.`
              : "Sign in with your Coach or Admin account to manage schedules, direct payments, and platform operations."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/account"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm"
            >
              {authEmail ? "Go to My Account" : "Sign In / Create Account"}
            </Link>
            <Link
              href="/browse"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold"
            >
              Explore Offerings
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-10">
      {/* Header + Admin / Coach View Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-5">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
            {effectiveViewMode === "admin"
              ? linkedCoachId
                ? "Owner / Admin · Founding Coach"
                : "Owner / Admin Operations"
              : "Coach Hub"}
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 mt-0.5 min-w-0">
            {effectiveViewMode === "admin" ? (
              "CheerSphere Admin Hub"
            ) : isAdmin ? (
              <span className="flex flex-nowrap items-center gap-1 min-w-0 max-w-full">
                <span className="relative inline-flex items-center min-w-0 shrink rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 hover:border-brand-300 pl-2.5 pr-1.5 py-0.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors focus-within:ring-2 focus-within:ring-brand-500">
                  <span className="truncate min-w-0">{activeCoach.name}</span>
                  <ChevronDown
                    className="w-4 h-4 sm:w-5 sm:h-5 text-slate-500 ml-0.5 shrink-0"
                    aria-hidden="true"
                  />
                  <select
                    aria-label="Select coach dashboard to view"
                    value={selectedCoachId}
                    onChange={(e) => setSelectedCoachId(e.target.value)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base font-normal"
                  >
                    {coaches.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.city}, {c.state})
                      </option>
                    ))}
                  </select>
                </span>
                <span className="shrink-0 whitespace-nowrap">&apos;s Coach Hub</span>
              </span>
            ) : (
              `${activeCoach.name}'s Coach Hub`
            )}
          </h1>
          {effectiveViewMode === "admin" && (
            <p className="text-sm text-slate-600 mt-1">
              Track marketplace supply, outbound gym referrals, pending coach/gym signups, and auto-importer health.
            </p>
          )}
        </div>

        {/* Role View Switcher with Tab Pill Glide — Visible to all Owner / Admins (Stephen & Zach) */}
        {isAdmin && (
          <div className="flex items-center justify-between md:justify-end gap-2 w-full md:w-auto">
            <SegmentedGlide
              value={effectiveViewMode}
              onChange={setViewMode}
              className="shrink-0"
              options={[
                {
                  value: "admin",
                  label: (
                    <>
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span className="sm:hidden">Admin</span>
                      <span className="hidden sm:inline">Admin View</span>
                    </>
                  ),
                },
                {
                  value: "coach",
                  label: (
                    <>
                      <UserCheck className="w-4 h-4 shrink-0" />
                      <span className="sm:hidden">Coach</span>
                      <span className="hidden sm:inline">Coach View</span>
                    </>
                  ),
                },
              ]}
            />
            {effectiveViewMode === "coach" && (
              <button
                type="button"
                disabled={togglingProOverride}
                onClick={handleToggleAdminProOverride}
                className="min-h-[38px] px-3 py-1.5 rounded-full text-xs font-bold border border-brand-200 bg-brand-50 text-brand-700 hover:bg-brand-100 disabled:opacity-60 whitespace-nowrap shrink-0 transition-colors"
              >
                {togglingProOverride
                  ? "Saving..."
                  : activeCoach.pro_override
                  ? "Revoke Free Pro"
                  : "Grant Free Pro"}
              </button>
            )}
          </div>
        )}
      </div>

      {/* ===================== PLATFORM ADMIN VIEW ===================== */}
      {effectiveViewMode === "admin" && (
        <div className="space-y-8 animate-page-flow">
          {/* 4 Marketplace KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Connected Gyms
                </span>
                <Building2 className="w-4 h-4 text-brand-600" />
              </div>
              <p className="font-display font-extrabold text-3xl text-slate-900 mt-2">
                {adminStats.gymCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {adminStats.publishedExternal} auto-synced listings
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Verified Coaches
                </span>
                <Users className="w-4 h-4 text-indigo-600" />
              </div>
              <p className="font-display font-extrabold text-3xl text-slate-900 mt-2">
                {adminStats.coachCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {SERVICES.length} native bookable lessons
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Native Bookings
                </span>
                <Calendar className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="font-display font-extrabold text-3xl text-slate-900 mt-2">
                {adminStats.confirmedReservations}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Est. {formatPrice(adminStats.estimatedGmvCents)} direct-to-coach
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Gym Referrals (30d)
                </span>
                <MousePointerClick className="w-4 h-4 text-amber-600" />
              </div>
              <p className="font-display font-extrabold text-3xl text-slate-900 mt-2">
                {adminStats.outboundClicks30d}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Clicks to Acuity / iClassPro / GoMotion
              </p>
            </div>
          </div>

          {/* 2-Column Ops Row: Auto-Importer Health + Unmet Demand Insights */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Auto-Importer Sync Health */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-brand-600" />
                  <h2 className="font-display font-bold text-base text-slate-900">
                    Auto-Importer Portal Health
                  </h2>
                </div>
                <Link
                  href="/importer"
                  className="text-xs font-semibold text-brand-600 hover:underline"
                >
                  Manage Portals →
                </Link>
              </div>
              <div className="space-y-3">
                {sources.map((src) => (
                  <div
                    key={src.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {src.gymName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {src.city}, {src.state} ·{" "}
                        <span className="uppercase font-semibold text-brand-700">
                          {src.platform}
                        </span>{" "}
                        · {src.listingCount} listings
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Active
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Unmet Demand / Recruiting Insights */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6">
              <div className="mb-4">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-brand-600" />
                  <h2 className="font-display font-bold text-base text-slate-900">
                    Unmet Search Demand (Where to Recruit Next)
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Automatically logs cities or skills parents searched for on
                  Explore that returned zero local matches — shows you where to
                  recruit coaches next.
                </p>
              </div>
              <div className="space-y-3">
                {unmetSearches.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    No unmet search queries logged yet. Real parent searches
                    from Explore that don&apos;t match a local coach will appear
                    here automatically.
                  </p>
                ) : (
                  unmetSearches.map((item) => (
                    <div
                      key={item.query}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {item.query}
                        </p>
                        <p className="text-xs text-slate-500">
                          Parent search with no local match yet
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 text-xs font-bold shrink-0">
                        {item.searches} search{item.searches > 1 ? "es" : ""}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Pending Coach & Gym Account Signups */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-display font-bold text-base text-slate-900">
                Recent Coach &amp; Gym Account Signups ({submissions.length})
              </h2>
              <Link
                href="/account"
                className="text-xs font-semibold text-brand-600 hover:underline"
              >
                Preview Sign-Up Flow →
              </Link>
            </div>
            {submissions.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                No new coach or gym signups in this session yet. Try creating a
                Coach or Gym account on{" "}
                <Link href="/account" className="text-brand-600 font-semibold">
                  /account
                </Link>{" "}
                to see it appear here live for Admin approval.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {submissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-50 text-amber-800 border border-amber-200">
                          Pending {sub.type}
                        </span>
                        <span className="font-bold text-sm text-slate-900">
                          {sub.name}
                        </span>
                        <span className="text-xs text-slate-500">
                          · {sub.city}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        {sub.email}
                        {sub.gymOrUrl ? ` · ${sub.gymOrUrl}` : ""}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl self-start sm:self-auto">
                      Ready to Verify
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Platform-Wide Multi-Coach Pop-Up Clinics & Events */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-brand-600" />
                  Pop-Up Clinics &amp; Multi-Coach Events ({popupEvents.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  All one-off multi-coach clinics created across CheerSphere.
                  Switch to Coach View → Pop-Up Events to create or edit clinics.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewMode("coach");
                  setCoachTab("schedule");
                  setAvailabilitySubTab("events");
                }}
                className="text-xs font-semibold text-brand-600 hover:underline shrink-0 self-start sm:self-auto"
              >
                Open Pop-Up Events Manager →
              </button>
            </div>
            {popupEvents.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                No pop-up clinics created yet. Click{" "}
                <strong>Open Pop-Up Events Manager →</strong> above to host a
                multi-coach clinic.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {popupEvents.map((evt) => {
                  const evtDates = getPopUpEventDates(evt);
                  const lastEvtDate = evtDates[evtDates.length - 1] || evt.date;
                  const adminTodayIso = new Intl.DateTimeFormat("en-CA", {
                    timeZone: "America/New_York",
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                  }).format(new Date());
                  const isPastEvt = lastEvtDate < adminTodayIso;
                  return (
                  <div
                    key={evt.id}
                    className={`px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isPastEvt ? "bg-slate-50/75" : ""
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isPastEvt
                              ? "bg-slate-200/80 text-slate-700"
                              : "bg-brand-50 text-brand-700"
                          }`}
                        >
                          {evt.date}
                        </span>
                        {isPastEvt && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-200 text-slate-700">
                            Completed
                          </span>
                        )}
                        <span className="font-bold text-sm text-slate-900">
                          {evt.title}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {evt.locationName} ({evt.city}, {evt.state}) ·{" "}
                        {evt.coaches.length} coach
                        {evt.coaches.length === 1 ? "" : "es"}
                      </p>
                    </div>
                    {!isPastEvt && (
                      <Link
                        href={`/events/${evt.slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-brand-700 hover:bg-brand-50 self-start sm:self-auto"
                      >
                        Open Event Page
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* All Platform Native Bookings */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base text-slate-900">
                  All CheerSphere Bookings — Direct Through Site (
                  {bookings.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Every private lesson reserved directly inside CheerSphere&apos;s
                  built-in booking flow across all independent coaches (excludes
                  external gym portal clicks).
                </p>
              </div>
              <Link
                href="/book"
                className="text-xs font-semibold text-brand-600 hover:underline shrink-0"
              >
                + New Reservation
              </Link>
            </div>
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Loading activity...
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <div
                    key={b.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                          {b.confirmationCode}
                        </span>
                        <span className="text-xs font-semibold text-brand-700">
                          Coach {b.coachName}
                        </span>
                        <span className="text-xs text-slate-400">
                          · {b.locationName}
                        </span>
                      </div>
                      <p className="text-sm font-bold text-slate-900">
                        {b.serviceTitle} ({b.durationMinutes} min) —{" "}
                        {b.athleteName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {b.date} · {formatTime12h(b.startTime)}–
                        {formatTime12h(b.endTime)} ET
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-display font-bold text-slate-900">
                        {formatPrice(b.priceCents)}
                      </span>
                      <Link
                        href={`/booking/${b.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-white"
                      >
                        Details
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== INDIVIDUAL COACH VIEW ===================== */}
      {effectiveViewMode === "coach" && (() => {
        const coachIsPro = isProCoach(activeCoach);
        const etParts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "America/New_York",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).formatToParts(new Date());
        const getEt = (t: string) =>
          etParts.find((p) => p.type === t)?.value || "00";
        const todayIso = `${getEt("year")}-${getEt("month")}-${getEt("day")}`;
        const nowHhMm = `${String(Number(getEt("hour")) % 24).padStart(
          2,
          "0"
        )}:${getEt("minute")}`;
        const isBookingPast = (b: Booking) =>
          b.date < todayIso || (b.date === todayIso && b.endTime <= nowHhMm);

        const upcomingBookings = coachBookings
          .filter((b) => b.status === "confirmed" && !isBookingPast(b))
          .sort((a, b) =>
            `${a.date} ${a.startTime}`.localeCompare(
              `${b.date} ${b.startTime}`
            )
          );
        const pastBookings = coachBookings
          .filter((b) => b.status === "cancelled" || isBookingPast(b))
          .sort((a, b) =>
            `${b.date} ${b.startTime}`.localeCompare(
              `${a.date} ${a.startTime}`
            )
          );
        const visibleBookings =
          bookingsFilter === "upcoming" ? upcomingBookings : pastBookings;

        const renderPaymentBadge = (b: Booking) => {
          if (b.paymentStatus === "refunded") {
            return (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 whitespace-nowrap">
                Refunded
              </span>
            );
          }
          if (b.paidDirectly || b.paymentStatus === "paid") {
            return (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                Paid
              </span>
            );
          }
          return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
              Direct Pay
            </span>
          );
        };

        return (
        <div className="space-y-4 sm:space-y-5 animate-page-flow">
          {/* Responsive 4-Tab Bar — 2×2 grid of navigation cards on mobile (<768px), horizontal bar on desktop */}
          <div
            role="tablist"
            aria-label="Coach Hub sections"
            className="grid grid-cols-2 gap-2.5 md:flex md:flex-wrap md:gap-2"
          >
            {(
              [
                {
                  id: "overview",
                  mobileLabel: "Bookings",
                  desktopLabel: "Overview / Bookings",
                  icon: Calendar,
                  locked: false,
                },
                {
                  id: "schedule",
                  mobileLabel: "Schedule",
                  desktopLabel: "Schedule & Calendar",
                  icon: CalendarClock,
                  locked: false,
                },
                {
                  id: "payments",
                  mobileLabel: "Payments",
                  desktopLabel: "Payments & Payouts",
                  icon: CreditCard,
                  locked: false,
                },
                {
                  id: "notifications",
                  mobileLabel: "Billing",
                  desktopLabel: "Notifications & Billing",
                  icon: Settings2,
                  locked: !coachIsPro,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = coachTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setCoachTab(tab.id)}
                  className={`relative w-full md:w-auto min-h-[68px] md:min-h-[44px] flex flex-col md:inline-flex md:flex-row items-center justify-center gap-1.5 px-3 py-3 md:px-4 md:py-2.5 rounded-2xl md:rounded-xl text-xs md:text-sm font-semibold transition-all border md:whitespace-nowrap ${
                    isActive
                      ? "bg-brand-600 text-white border-brand-600 shadow-sm"
                      : "bg-white text-slate-800 md:text-slate-700 border-slate-200 hover:border-brand-300 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:shadow-none"
                  }`}
                >
                  <Icon className="w-5 h-5 md:w-4 md:h-4 shrink-0" />
                  <span className="md:hidden leading-tight text-center">
                    {tab.mobileLabel}
                  </span>
                  <span className="hidden md:inline">{tab.desktopLabel}</span>
                  {tab.locked && (
                    <Lock
                      className="w-3 h-3 opacity-60 absolute top-2 right-2 md:static md:w-3.5 md:h-3.5 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Compact Coach Utility Bar (Identity + Tier Badge + Copy Profile Link + Install) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 px-2.5 py-2 sm:px-3.5 sm:py-2.5 flex flex-nowrap items-center justify-between gap-1.5 sm:gap-2">
            <div className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
              <span className="hidden sm:inline-flex items-center gap-1 min-w-0">
                <span className="shrink-0">
                  {isAdmin && activeCoach.id !== linkedCoachId
                    ? "Viewing"
                    : "Signed in as"}
                </span>
                <span className="font-bold text-slate-900 truncate">
                  {activeCoach.name}
                </span>
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-1 sm:py-0.5 rounded-full text-[11px] sm:text-[10px] font-bold border whitespace-nowrap shrink-0 ${
                  coachIsPro
                    ? activeCoach.pro_override
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-brand-50 text-brand-700 border-brand-200"
                    : "bg-slate-100 text-slate-600 border-slate-200"
                }`}
              >
                {coachIsPro
                  ? activeCoach.pro_override
                    ? "Pro Pilot"
                    : "Pro"
                  : "Free"}
              </span>
            </div>

            <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyBioLink}
                className="min-h-[36px] inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-brand-300 text-xs font-semibold text-brand-700 whitespace-nowrap shrink-0"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Profile link</span>
                  </>
                )}
              </button>
              <AddToHomeScreenButton compact />
            </div>
          </div>

          {/* ---- TAB 1: OVERVIEW / BOOKINGS ---- */}
          {coachTab === "overview" && (
            <div className="space-y-4">
              {!coachIsPro && (
                <ProEarlyAccessBanner
                  compact
                  coachName={activeCoach.name}
                  coachEmail={activeCoach.email}
                />
              )}
              <>
                  {refundToastMsg && (
                    <div className="rounded-xl bg-brand-50 border border-brand-200 px-4 py-3 text-xs sm:text-sm font-semibold text-brand-900 flex items-center justify-between gap-2 shadow-sm">
                      <span>{refundToastMsg}</span>
                      <button
                        type="button"
                        onClick={() => setRefundToastMsg(null)}
                        className="text-brand-700 hover:text-brand-950 p-1 shrink-0"
                        aria-label="Dismiss refund notice"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {/* Pro KPI Summary Strip */}
                  <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-3 sm:p-4">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">
                          Sessions
                        </span>
                        <Calendar className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                      </div>
                      <p className="font-display font-extrabold text-lg sm:text-2xl text-slate-900 mt-0.5 tabular-nums">
                        {coachStats.confirmedCount}
                      </p>
                      <p className="text-[10px] sm:text-xs text-slate-500 truncate">
                        {coachStats.totalHours}h booked
                      </p>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-3 sm:p-4">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">
                          Direct Pay
                        </span>
                        <Wallet className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      </div>
                      <p className="font-display font-extrabold text-lg sm:text-2xl text-slate-900 mt-0.5 tabular-nums">
                        {formatPrice(coachStats.dueAtLessonCents)}
                      </p>
                      <p className="text-[10px] sm:text-xs text-slate-500 truncate">
                        Due at lesson
                      </p>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-3 sm:p-4">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500 truncate">
                          Paid
                        </span>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      </div>
                      <p className="font-display font-extrabold text-lg sm:text-2xl text-slate-900 mt-0.5 tabular-nums">
                        {formatPrice(coachStats.paidDirectlyCents)}
                      </p>
                      <p className="text-[10px] sm:text-xs text-slate-500 truncate">
                        Collected
                      </p>
                    </div>
                  </div>

                  {/* Bookings Container (Upcoming / Past Toggle + Desktop Table + Mobile Cards) */}
                  <div
                    ref={scheduleSectionRef}
                    className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden scroll-mt-20"
                  >
                    <div className="px-4 sm:px-6 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 flex-wrap">
                        <h2 className="font-display font-bold text-base text-slate-900">
                          Bookings
                        </h2>
                        <SegmentedGlide
                          size="sm"
                          value={bookingsFilter}
                          onChange={setBookingsFilter}
                          options={[
                            {
                              value: "upcoming",
                              label: (
                                <span>Upcoming ({upcomingBookings.length})</span>
                              ),
                            },
                            {
                              value: "past",
                              label: <span>Past ({pastBookings.length})</span>,
                            },
                          ]}
                        />
                      </div>
                      <Link
                        href={`/coaches/${activeCoach.slug}`}
                        className="text-xs font-semibold text-brand-600 hover:underline shrink-0"
                      >
                        Public profile →
                      </Link>
                    </div>

                    {visibleBookings.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500">
                        No {bookingsFilter} bookings for {activeCoach.name} yet.
                      </div>
                    ) : (
                      <>
                        {/* Desktop Scannable Table View (md+) */}
                        <div className="hidden md:block overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                <th className="px-5 py-3">Date &amp; Time</th>
                                <th className="px-5 py-3">Athlete &amp; Lesson</th>
                                <th className="px-5 py-3">Payment</th>
                                <th className="px-5 py-3 text-right">Amount</th>
                                <th className="px-5 py-3 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                              {visibleBookings.map((b) => {
                                const isPaid =
                                  Boolean(b.paidDirectly) ||
                                  b.paymentStatus === "paid";
                                const isPaidOnline =
                                  b.paymentStatus === "paid" &&
                                  Boolean(b.stripePaymentIntentId);
                                const isPaidDirectly =
                                  Boolean(b.paidDirectly) ||
                                  (b.paymentStatus === "paid" &&
                                    !b.stripePaymentIntentId);
                                const isUnpaid =
                                  !isPaidOnline && !isPaidDirectly;
                                const isPastSession = isBookingPast(b);
                                const canModifySchedule =
                                  b.status === "confirmed" && !isPastSession;
                                const isRescheduling =
                                  canModifySchedule &&
                                  reschedulingBookingId === b.id;
                                return (
                                  <tr
                                    key={b.id}
                                    className={`align-top ${
                                      isPastSession || b.status === "cancelled"
                                        ? "bg-slate-50/75 hover:bg-slate-100/70"
                                        : "hover:bg-slate-50/60"
                                    }`}
                                  >
                                    <td className="px-5 py-3.5 whitespace-nowrap">
                                      <p className="text-xs font-extrabold text-slate-900 tabular-nums">
                                        {b.date}
                                      </p>
                                      <p className="text-xs text-slate-600 tabular-nums">
                                        {formatTime12h(b.startTime)}–
                                        {formatTime12h(b.endTime)}
                                      </p>
                                      {b.status === "cancelled" ? (
                                        <span className="mt-1 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700">
                                          Cancelled
                                        </span>
                                      ) : isPastSession ? (
                                        <span className="mt-1 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 text-slate-700">
                                          Completed
                                        </span>
                                      ) : null}
                                    </td>
                                    <td className="px-5 py-3.5">
                                      <p className="font-bold text-slate-900 text-sm">
                                        {b.athleteName}{" "}
                                        <span className="text-xs font-medium text-slate-500">
                                          (Age {b.athleteAge} · {b.athleteLevel})
                                        </span>
                                      </p>
                                      <p className="text-xs text-slate-600">
                                        {b.serviceTitle} ({b.durationMinutes}m) ·{" "}
                                        {b.locationName}
                                      </p>
                                      <p className="text-[11px] text-slate-500 mt-0.5">
                                        <a
                                          href={`mailto:${b.contactEmail}`}
                                          className="text-brand-700 hover:underline"
                                        >
                                          {b.contactEmail}
                                        </a>
                                        {b.contactPhone
                                          ? ` · ${b.contactPhone}`
                                          : ""}{" "}
                                        · #{b.confirmationCode}
                                      </p>
                                      {b.priorUnpaidFlags &&
                                      b.priorUnpaidFlags > 0 ? (
                                        <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-300 text-amber-900 text-[10px] font-semibold">
                                          <AlertTriangle className="w-3 h-3 text-amber-600" />
                                          {b.priorUnpaidFlags} prior unpaid flag
                                          {b.priorUnpaidFlags > 1 ? "s" : ""}
                                        </span>
                                      ) : null}
                                      {isRescheduling && (() => {
                                        const bookingServices =
                                          getBookingCoachServices(b.coachId);
                                        const currentKey = `${b.serviceId}::${b.optionId}`;
                                        const hasCurrentInList =
                                          bookingServices.some((s) =>
                                            (s.options || []).some(
                                              (o) =>
                                                `${s.id}::${o.id}` === currentKey
                                            )
                                          );
                                        return (
                                          <div className="mt-2.5 rounded-xl bg-brand-50/70 border border-brand-200 p-3 space-y-2 max-w-md">
                                            <p className="text-xs font-bold text-brand-900">
                                              Edit / Reschedule {b.athleteName}
                                            </p>
                                            <div className="space-y-1">
                                              <label
                                                htmlFor={`edit-lesson-${b.id}`}
                                                className="block text-[11px] font-semibold text-slate-700"
                                              >
                                                Lesson &amp; duration
                                              </label>
                                              <select
                                                id={`edit-lesson-${b.id}`}
                                                value={
                                                  rescheduleServiceOptionKey ||
                                                  currentKey
                                                }
                                                onChange={(e) => {
                                                  setRescheduleServiceOptionKey(
                                                    e.target.value
                                                  );
                                                  setRescheduleError(null);
                                                }}
                                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-base sm:text-xs text-slate-900"
                                              >
                                                {!hasCurrentInList && (
                                                  <option value={currentKey}>
                                                    {b.serviceTitle} —{" "}
                                                    {b.durationMinutes}m (
                                                    {formatPrice(b.priceCents)})
                                                  </option>
                                                )}
                                                {bookingServices.map((svc) =>
                                                  (svc.options || []).map(
                                                    (opt) => {
                                                      const optKey = `${svc.id}::${opt.id}`;
                                                      const disabledDiffPrice =
                                                        isPaidOnline &&
                                                        opt.priceCents !==
                                                          b.priceCents;
                                                      return (
                                                        <option
                                                          key={optKey}
                                                          value={optKey}
                                                          disabled={
                                                            disabledDiffPrice
                                                          }
                                                        >
                                                          {svc.title} —{" "}
                                                          {opt.durationMinutes}m
                                                          (
                                                          {formatPrice(
                                                            opt.priceCents
                                                          )}
                                                          )
                                                          {disabledDiffPrice
                                                            ? " · Stripe price locked"
                                                            : ""}
                                                        </option>
                                                      );
                                                    }
                                                  )
                                                )}
                                              </select>
                                              {isPaidOnline && (
                                                <p className="text-[11px] text-slate-600">
                                                  Paid online via Stripe — only
                                                  same-price lesson swaps can be
                                                  saved directly.
                                                </p>
                                              )}
                                            </div>
                                            <div className="grid grid-cols-2 gap-2">
                                              <input
                                                type="date"
                                                aria-label="Lesson date"
                                                value={rescheduleDate}
                                                onChange={(e) => {
                                                  setRescheduleDate(
                                                    e.target.value
                                                  );
                                                  setRescheduleError(null);
                                                }}
                                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-base sm:text-xs"
                                              />
                                              <input
                                                type="time"
                                                aria-label="Lesson start time"
                                                step={60}
                                                value={rescheduleTime}
                                                onChange={(e) => {
                                                  setRescheduleTime(
                                                    e.target.value
                                                  );
                                                  setRescheduleError(null);
                                                }}
                                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-base sm:text-xs"
                                              />
                                            </div>
                                            {rescheduleError && (
                                              <p className="text-xs font-medium text-red-700">
                                                {rescheduleError}
                                              </p>
                                            )}
                                            <div className="flex items-center gap-2">
                                              <button
                                                type="button"
                                                disabled={savingReschedule}
                                                onClick={() =>
                                                  handleRescheduleBooking(b.id)
                                                }
                                                className="px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
                                              >
                                                {savingReschedule
                                                  ? "Saving..."
                                                  : "Save"}
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setReschedulingBookingId(
                                                    null
                                                  );
                                                  setRescheduleError(null);
                                                }}
                                                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600"
                                              >
                                                Cancel
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      })()}
                                    </td>
                                    <td className="px-5 py-3.5 whitespace-nowrap">
                                      <div className="flex flex-col items-start gap-1">
                                        {renderPaymentBadge(b)}
                                        {b.creditAppliedCents &&
                                        b.creditAppliedCents > 0 ? (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">
                                            Credit Applied (−{formatPrice(b.creditAppliedCents)})
                                          </span>
                                        ) : null}
                                        {b.creditIssuedId ? (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200 whitespace-nowrap">
                                            Credit Issued ({formatPrice(b.creditIssuedCents ?? b.priceCents)})
                                          </span>
                                        ) : null}
                                        {b.nonPaymentFlagged && (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800">
                                            Flagged
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="px-5 py-3.5 text-right whitespace-nowrap font-display font-extrabold text-slate-900 tabular-nums">
                                      {formatPrice(b.priceCents)}
                                    </td>
                                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                      <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                                        {b.status === "confirmed" && (
                                          <button
                                            type="button"
                                            onClick={() => handleTogglePaid(b.id)}
                                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                              isPaid
                                                ? "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                                                : "bg-brand-600 border-brand-600 text-white hover:bg-brand-700"
                                            }`}
                                          >
                                            {isPaid ? "Paid ✓" : "Mark paid"}
                                          </button>
                                        )}
                                        {isPaid && b.paymentStatus !== "refunded" && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleRefundStub(b.athleteName)
                                            }
                                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 transition-colors"
                                          >
                                            Refund
                                          </button>
                                        )}
                                        {canModifySchedule && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setReschedulingBookingId(
                                                isRescheduling ? null : b.id
                                              );
                                              setRescheduleDate(b.date);
                                              setRescheduleTime(b.startTime);
                                              setRescheduleServiceOptionKey(
                                                `${b.serviceId}::${b.optionId}`
                                              );
                                              setRescheduleError(null);
                                            }}
                                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                          >
                                            Edit / Reschedule
                                          </button>
                                        )}
                                        {canModifySchedule && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setCancellingBookingId(
                                                cancellingBookingId === b.id
                                                  ? null
                                                  : b.id
                                              )
                                            }
                                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 border border-transparent hover:border-red-200 hover:bg-red-50"
                                          >
                                            Cancel
                                          </button>
                                        )}
                                      </div>
                                      {canModifySchedule &&
                                        cancellingBookingId === b.id && (
                                        <div className="mt-2 ml-auto max-w-xs rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-1.5 text-left">
                                          <p className="text-[11px] font-bold text-slate-700">
                                            {isUnpaid
                                              ? "Cancel unpaid lesson (no payment collected):"
                                              : isPaidDirectly
                                              ? "Paid directly (Venmo / Zelle / Cash):"
                                              : "Paid online via Stripe:"}
                                          </p>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleCancelBooking(
                                                b.id,
                                                "parent_cancel"
                                              )
                                            }
                                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold text-center"
                                          >
                                            {isUnpaid
                                              ? "Parent Cancelled / No-Show"
                                              : "Parent Cancelled / No-Show (No Refund)"}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleCancelBooking(
                                                b.id,
                                                "coach_refund_stub"
                                              )
                                            }
                                            className="w-full px-2.5 py-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 text-[11px] font-bold text-center"
                                          >
                                            {isUnpaid
                                              ? "Coach Cancelled"
                                              : isPaidDirectly
                                              ? "Coach Cancelled (Refund Directly)"
                                              : "Coach Cancelled / Refund Required (Full Stripe Refund)"}
                                          </button>
                                          <p className="text-[10px] text-slate-600 text-center">
                                            Need a different time or lesson
                                            type? Close this and tap Edit /
                                            Reschedule.
                                          </p>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setCancellingBookingId(null)
                                            }
                                            className="w-full py-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                                          >
                                            Keep Booking
                                          </button>
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Mobile Stacked Cards (<768px — zero horizontal scroll) */}
                        <div className="md:hidden divide-y divide-slate-100">
                          {visibleBookings.map((b) => {
                            const isPaid =
                              Boolean(b.paidDirectly) ||
                              b.paymentStatus === "paid";
                            const isPaidOnline =
                              b.paymentStatus === "paid" &&
                              Boolean(b.stripePaymentIntentId);
                            const isPaidDirectly =
                              Boolean(b.paidDirectly) ||
                              (b.paymentStatus === "paid" &&
                                !b.stripePaymentIntentId);
                            const isUnpaid = !isPaidOnline && !isPaidDirectly;
                            const isPastSession = isBookingPast(b);
                            const canModifySchedule =
                              b.status === "confirmed" && !isPastSession;
                            const actionsOpen =
                              expandedBookingActionsId === b.id ||
                              (canModifySchedule &&
                                reschedulingBookingId === b.id);

                            return (
                              <div
                                key={b.id}
                                className={`p-4 space-y-2.5 ${
                                  isPastSession || b.status === "cancelled"
                                    ? "bg-slate-50/75"
                                    : ""
                                }`}
                              >
                                {b.priorUnpaidFlags && b.priorUnpaidFlags > 0 ? (
                                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-300 text-amber-900 text-[10px] font-semibold">
                                    <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                                    {b.priorUnpaidFlags} prior unpaid flag
                                    {b.priorUnpaidFlags > 1 ? "s" : ""} for{" "}
                                    {b.contactEmail}
                                  </div>
                                ) : null}

                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                    <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                                      {b.date} · {formatTime12h(b.startTime)}–
                                      {formatTime12h(b.endTime)}
                                    </span>
                                    {renderPaymentBadge(b)}
                                    {b.creditAppliedCents &&
                                    b.creditAppliedCents > 0 ? (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">
                                        Credit Applied (−{formatPrice(b.creditAppliedCents)})
                                      </span>
                                    ) : null}
                                    {b.creditIssuedId ? (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200 whitespace-nowrap">
                                        Credit Issued ({formatPrice(b.creditIssuedCents ?? b.priceCents)})
                                      </span>
                                    ) : null}
                                    {b.status === "cancelled" ? (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700">
                                        Cancelled
                                      </span>
                                    ) : isPastSession ? (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/80 text-slate-700">
                                        Completed
                                      </span>
                                    ) : null}
                                    {b.nonPaymentFlagged && (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-800">
                                        Flagged
                                      </span>
                                    )}
                                  </div>
                                  <span className="font-display font-extrabold text-base text-slate-900 tabular-nums shrink-0">
                                    {formatPrice(b.priceCents)}
                                  </span>
                                </div>

                                <div className="space-y-0.5">
                                  <p className="font-display font-bold text-sm text-slate-900 leading-snug">
                                    {b.athleteName}{" "}
                                    <span className="text-slate-500 font-medium text-xs">
                                      (Age {b.athleteAge} · {b.athleteLevel})
                                    </span>
                                  </p>
                                  <p className="text-xs text-slate-600 font-medium">
                                    {b.serviceTitle} ({b.durationMinutes}m) ·{" "}
                                    {b.locationName}
                                  </p>
                                  {b.notes && (
                                    <p className="text-[11px] text-slate-500 italic">
                                      Goal: &ldquo;{b.notes}&rdquo;
                                    </p>
                                  )}
                                </div>

                                <div className="flex flex-col gap-2 pt-1">
                                  {b.status === "confirmed" && (
                                    <button
                                      type="button"
                                      onClick={() => handleTogglePaid(b.id)}
                                      className={`w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold border transition-colors ${
                                        isPaid
                                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                          : "bg-brand-600 border-brand-600 text-white"
                                      }`}
                                    >
                                      <Check className="w-4 h-4" />
                                      {isPaid ? "Paid ✓" : "Mark paid"}
                                    </button>
                                  )}
                                  {isPaid && b.paymentStatus !== "refunded" && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRefundStub(b.athleteName)
                                      }
                                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold border border-purple-200 bg-purple-50 text-purple-700"
                                    >
                                      Refund
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedBookingActionsId(
                                        actionsOpen ? null : b.id
                                      )
                                    }
                                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold border border-slate-200 bg-white text-slate-700"
                                  >
                                    {isPastSession || b.status === "cancelled"
                                      ? "Details & contact"
                                      : "Booking actions"}
                                    {actionsOpen ? (
                                      <ChevronUp className="w-4 h-4 text-slate-400" />
                                    ) : (
                                      <ChevronDown className="w-4 h-4 text-slate-400" />
                                    )}
                                  </button>
                                </div>

                                {actionsOpen && (
                                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-2.5">
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                                      <a
                                        href={`mailto:${b.contactEmail}`}
                                        className="inline-flex items-center gap-1 text-brand-700 hover:underline font-medium"
                                      >
                                        <Mail className="w-3.5 h-3.5 shrink-0" />
                                        {b.contactEmail}
                                      </a>
                                      {b.contactPhone && (
                                        <a
                                          href={`tel:${b.contactPhone}`}
                                          className="inline-flex items-center gap-1 text-brand-700 hover:underline font-medium"
                                        >
                                          <Phone className="w-3.5 h-3.5 shrink-0" />
                                          {b.contactPhone}
                                        </a>
                                      )}
                                      <span className="font-mono text-[11px] text-slate-500">
                                        #{b.confirmationCode}
                                      </span>
                                    </div>

                                    <div className="flex flex-col gap-2 pt-2 border-t border-slate-200/70">
                                      {canModifySchedule && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setReschedulingBookingId(
                                              reschedulingBookingId === b.id
                                                ? null
                                                : b.id
                                            );
                                            setRescheduleDate(b.date);
                                            setRescheduleTime(b.startTime);
                                            setRescheduleServiceOptionKey(
                                              `${b.serviceId}::${b.optionId}`
                                            );
                                            setRescheduleError(null);
                                          }}
                                          className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-brand-200 bg-white text-brand-700"
                                        >
                                          <Clock className="w-3.5 h-3.5" />
                                          Edit / Reschedule
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleToggleFlag(b.id)}
                                        className={`w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border ${
                                          b.nonPaymentFlagged
                                            ? "bg-red-50 border-red-300 text-red-700"
                                            : "bg-white border-slate-200 text-slate-600"
                                        }`}
                                      >
                                        <Flag className="w-3.5 h-3.5" />
                                        {b.nonPaymentFlagged
                                          ? "Flagged unpaid"
                                          : "Flag unpaid"}
                                      </button>
                                      {canModifySchedule && (
                                        <div className="space-y-2">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setCancellingBookingId(
                                                cancellingBookingId === b.id
                                                  ? null
                                                  : b.id
                                              )
                                            }
                                            className="w-full min-h-[44px] inline-flex items-center justify-center px-3 py-2 rounded-xl text-xs font-bold text-red-600 bg-white border border-red-200 hover:bg-red-50"
                                          >
                                            Cancel Booking
                                          </button>
                                          {cancellingBookingId === b.id && (
                                            <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-2">
                                              <p className="text-[11px] font-bold text-slate-700">
                                                {isUnpaid
                                                  ? "Cancel unpaid lesson (no payment collected):"
                                                  : isPaidDirectly
                                                  ? "Paid directly (Venmo / Zelle / Cash):"
                                                  : "Paid online via Stripe:"}
                                              </p>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleCancelBooking(
                                                    b.id,
                                                    "parent_cancel"
                                                  )
                                                }
                                                className="w-full min-h-[44px] rounded-xl bg-slate-800 text-white text-xs font-bold px-3"
                                              >
                                                {isUnpaid
                                                  ? "Parent Cancelled / No-Show"
                                                  : "Parent Cancelled / No-Show (No Refund)"}
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleCancelBooking(
                                                    b.id,
                                                    "coach_refund_stub"
                                                  )
                                                }
                                                className="w-full min-h-[44px] rounded-xl bg-purple-50 border border-purple-200 text-purple-800 text-xs font-bold px-3"
                                              >
                                                {isUnpaid
                                                  ? "Coach Cancelled"
                                                  : isPaidDirectly
                                                  ? "Coach Cancelled (Refund Directly)"
                                                  : "Coach Cancelled / Refund Required (Full Stripe Refund)"}
                                              </button>
                                              <p className="text-[10px] text-slate-600 text-center">
                                                Need a different time or lesson
                                                type? Close this and tap Edit /
                                                Reschedule.
                                              </p>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setCancellingBookingId(null)
                                                }
                                                className="w-full min-h-[38px] text-xs font-semibold text-slate-500"
                                              >
                                                Keep Booking
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>

                                    {reschedulingBookingId === b.id && (() => {
                                      const bookingServices =
                                        getBookingCoachServices(b.coachId);
                                      const currentKey = `${b.serviceId}::${b.optionId}`;
                                      const hasCurrentInList =
                                        bookingServices.some((s) =>
                                          (s.options || []).some(
                                            (o) =>
                                              `${s.id}::${o.id}` === currentKey
                                          )
                                        );
                                      return (
                                        <div className="rounded-xl bg-brand-50/70 border border-brand-200 p-3 space-y-2.5">
                                          <p className="text-xs font-bold text-brand-900">
                                            Edit / Reschedule {b.athleteName}
                                          </p>
                                          <div className="space-y-1">
                                            <label
                                              htmlFor={`edit-lesson-mobile-${b.id}`}
                                              className="block text-[11px] font-semibold text-slate-700"
                                            >
                                              Lesson &amp; duration
                                            </label>
                                            <select
                                              id={`edit-lesson-mobile-${b.id}`}
                                              value={
                                                rescheduleServiceOptionKey ||
                                                currentKey
                                              }
                                              onChange={(e) => {
                                                setRescheduleServiceOptionKey(
                                                  e.target.value
                                                );
                                                setRescheduleError(null);
                                              }}
                                              className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 bg-white text-base sm:text-xs text-slate-900"
                                            >
                                              {!hasCurrentInList && (
                                                <option value={currentKey}>
                                                  {b.serviceTitle} —{" "}
                                                  {b.durationMinutes}m (
                                                  {formatPrice(b.priceCents)})
                                                </option>
                                              )}
                                              {bookingServices.map((svc) =>
                                                (svc.options || []).map(
                                                  (opt) => {
                                                    const optKey = `${svc.id}::${opt.id}`;
                                                    const disabledDiffPrice =
                                                      isPaidOnline &&
                                                      opt.priceCents !==
                                                        b.priceCents;
                                                    return (
                                                      <option
                                                        key={optKey}
                                                        value={optKey}
                                                        disabled={
                                                          disabledDiffPrice
                                                        }
                                                      >
                                                        {svc.title} —{" "}
                                                        {opt.durationMinutes}m (
                                                        {formatPrice(
                                                          opt.priceCents
                                                        )}
                                                        )
                                                        {disabledDiffPrice
                                                          ? " · Stripe price locked"
                                                          : ""}
                                                      </option>
                                                    );
                                                  }
                                                )
                                              )}
                                            </select>
                                            {isPaidOnline && (
                                              <p className="text-[11px] text-slate-600">
                                                Paid online via Stripe — only
                                                same-price lesson swaps can be
                                                saved directly.
                                              </p>
                                            )}
                                          </div>
                                          <div className="grid grid-cols-1 gap-2">
                                            <input
                                              type="date"
                                              aria-label="Lesson date"
                                              value={rescheduleDate}
                                              onChange={(e) => {
                                                setRescheduleDate(
                                                  e.target.value
                                                );
                                                setRescheduleError(null);
                                              }}
                                              className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 bg-white text-base sm:text-xs"
                                            />
                                            <input
                                              type="time"
                                              aria-label="Lesson start time"
                                              step={60}
                                              value={rescheduleTime}
                                              onChange={(e) => {
                                                setRescheduleTime(
                                                  e.target.value
                                                );
                                                setRescheduleError(null);
                                              }}
                                              className="w-full min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 bg-white text-base sm:text-xs"
                                            />
                                          </div>
                                          {rescheduleError && (
                                            <p className="text-xs font-medium text-red-700">
                                              {rescheduleError}
                                            </p>
                                          )}
                                          <div className="flex gap-2">
                                            <button
                                              type="button"
                                              disabled={savingReschedule}
                                              onClick={() =>
                                                handleRescheduleBooking(b.id)
                                              }
                                              className="flex-1 min-h-[44px] rounded-lg bg-brand-600 text-white text-xs font-bold"
                                            >
                                              {savingReschedule
                                                ? "Saving..."
                                                : "Save Changes"}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setReschedulingBookingId(null);
                                                setRescheduleError(null);
                                              }}
                                              className="min-h-[44px] px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600"
                                            >
                                              Discard
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })()}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </div>
              </>
            </div>
          )}

          {/* ---- TAB 3: PAYMENTS & PAYOUTS (Stripe Connect + Calculator + Direct Pay + Lessons & Rates) ---- */}
          {coachTab === "payments" && (() => {
            const renderLessonFields = (heading: string, onCancel: () => void) => (
              <form
                ref={lessonFormRef}
                onSubmit={handleAddLessonOffering}
                className="space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-sm sm:text-base text-slate-900">
                    {heading}
                  </h3>
                  <button
                    type="button"
                    onClick={onCancel}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    <X className="w-3.5 h-3.5" />
                    Cancel
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lesson Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Tumbling Private, 2-Man Stunt, Jumps"
                    value={lessonForm.title}
                    onChange={(e) =>
                      setLessonForm((f) => ({ ...f, title: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Skill Category
                    </label>
                    <select
                      value={lessonForm.category}
                      onChange={(e) => {
                        const nextCat = e.target.value as SkillCategory;
                        setLessonForm((f) => ({
                          ...f,
                          category: nextCat,
                          subcategory: SKILL_SUBCATEGORIES[nextCat]?.[0] || "",
                        }));
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      {SKILL_CATEGORIES.map((cat) => (
                        <option key={cat.name} value={cat.name}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Level / Focus
                    </label>
                    <select
                      value={lessonForm.subcategory}
                      onChange={(e) =>
                        setLessonForm((f) => ({
                          ...f,
                          subcategory: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      <option value="">All Levels</option>
                      {(SKILL_SUBCATEGORIES[lessonForm.category] || []).map(
                        (sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Duration (min)
                    </label>
                    <select
                      value={lessonForm.duration1}
                      onChange={(e) =>
                        setLessonForm((f) => ({
                          ...f,
                          duration1: Number(e.target.value),
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      {[30, 45, 60, 90, 120].map((m) => (
                        <option key={m} value={m}>
                          {m} min
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Price (USD) *
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={1000}
                      required
                      placeholder="e.g. 90"
                      value={lessonForm.price1}
                      onChange={(e) => {
                        setLessonErrorMsg(null);
                        setLessonForm((f) => ({
                          ...f,
                          price1: e.target.value,
                        }));
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lessonForm.enableOption2}
                    onChange={(e) =>
                      setLessonForm((f) => ({
                        ...f,
                        enableOption2: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-brand-600"
                  />
                  Add a 2nd duration / price option (e.g., 90 min extended)
                </label>

                {lessonForm.enableOption2 && (
                  <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-white border border-slate-200">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        2nd Duration
                      </label>
                      <select
                        value={lessonForm.duration2}
                        onChange={(e) =>
                          setLessonForm((f) => ({
                            ...f,
                            duration2: Number(e.target.value),
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                      >
                        {[30, 45, 60, 90, 120].map((m) => (
                          <option key={m} value={m}>
                            {m} min
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        2nd Price (USD) *
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={1000}
                        required={lessonForm.enableOption2}
                        placeholder="e.g. 120"
                        value={lessonForm.price2}
                        onChange={(e) => {
                          setLessonErrorMsg(null);
                          setLessonForm((f) => ({
                            ...f,
                            price2: e.target.value,
                          }));
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Short Description (optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="What athletes will work on during this lesson..."
                    value={lessonForm.shortDescription}
                    onChange={(e) =>
                      setLessonForm((f) => ({
                        ...f,
                        shortDescription: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                </div>

                {lessonErrorMsg && (
                  <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
                    {lessonErrorMsg}
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingLesson}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-bold shadow-sm disabled:opacity-60"
                  >
                    {editingLessonId ? (
                      <Save className="w-4 h-4" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                    {savingLesson
                      ? "Saving..."
                      : editingLessonId
                      ? "Save changes"
                      : "Add lesson"}
                  </button>
                  <button
                    type="button"
                    onClick={onCancel}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            );

            return (
              <div className="space-y-5">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <StripeConnectStatusCard
                    coach={activeCoach}
                    onTriggerOnboarding={handleStripeConnectOnboarding}
                    loading={stripeConnectLoading}
                    toastMsg={stripeConnectMsg}
                    errorMsg={stripeConnectError}
                  />
                  <NetPayoutCalculator services={activeCoachServices} />
                </div>

                {/* Direct Payment Instructions (Fallback) */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display font-bold text-base text-slate-900">
                        Direct Payment Instructions (Fallback)
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Shown to parents booking via Venmo, Zelle, Apple Cash,
                        or cash at lesson.
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                      No processing fee
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {PAYMENT_OPTIONS.map((method) => {
                      const active = profileForm.paymentMethods.includes(method);
                      return (
                        <button
                          key={method}
                          type="button"
                          onClick={() =>
                            setProfileForm((p) => ({
                              ...p,
                              paymentMethods: active
                                ? p.paymentMethods.filter((m) => m !== method)
                                : [...p.paymentMethods, method],
                            }))
                          }
                          className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                            active
                              ? "bg-brand-50 border-brand-500 text-brand-700"
                              : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {method}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Instructions Sent to Parents
                    </label>
                    <input
                      type="text"
                      value={profileForm.paymentInstructions}
                      onChange={(e) =>
                        setProfileForm((p) => ({
                          ...p,
                          paymentInstructions: e.target.value,
                        }))
                      }
                      placeholder="e.g., Venmo @ZachCheer · Zelle zach@cheersphere.net · Cash due at start of lesson"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={savingPayments}
                      onClick={handleSavePaymentInstructions}
                      className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold disabled:opacity-70 transition-colors"
                    >
                      <Save className="w-4 h-4" />
                      {savingPayments
                        ? "Saving..."
                        : "Save payment instructions"}
                    </button>
                    {paymentsSavedMsg && (
                      <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
                        ✓ {paymentsSavedMsg}
                      </p>
                    )}
                  </div>
                </div>

                {/* Top Header Row: Lessons & prices + "+ Add lesson" */}
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-lg text-slate-900">
                      Lessons &amp; prices ({activeCoachServices.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Updates immediately on /coaches and /book.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingLessonId(null);
                      setLessonErrorMsg(null);
                      setLessonForm((f) => ({
                        ...f,
                        title: "",
                        shortDescription: "",
                        price1: "",
                        price2: "",
                        enableOption2: false,
                      }));
                      setShowAddLessonForm((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-all shrink-0 ${
                      showAddLessonForm && !editingLessonId
                        ? "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200"
                        : "bg-brand-600 hover:bg-brand-700 text-white"
                    }`}
                  >
                    {showAddLessonForm && !editingLessonId ? (
                      <>
                        <X className="w-4 h-4" />
                        Close
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        Add lesson
                      </>
                    )}
                  </button>
                </div>

                {lessonSavedMsg && (
                  <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 rounded-xl">
                    ✓ {lessonSavedMsg}
                  </p>
                )}

                {/* Collapsible Add New Lesson Form */}
                {showAddLessonForm && !editingLessonId && (
                  <div className="bg-white rounded-2xl border border-brand-200 shadow-card p-5">
                    {renderLessonFields("Add new lesson & price", () => {
                      setShowAddLessonForm(false);
                      setLessonErrorMsg(null);
                    })}
                  </div>
                )}

                {/* Existing Lessons List — Edit opens IN-PLACE inside the clicked card */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
                  {activeCoachServices.length === 0 ? (
                    <div className="p-8 text-center space-y-3">
                      <p className="text-sm font-semibold text-slate-800">
                        No lessons listed yet
                      </p>
                      <p className="text-xs text-slate-500">
                        Add your first lesson type and custom rate so parents
                        can book you.
                      </p>
                      {!showAddLessonForm && (
                        <button
                          type="button"
                          onClick={() => setShowAddLessonForm(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
                        >
                          <Plus className="w-4 h-4" />
                          Add lesson
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {activeCoachServices.map((svc) => {
                        const isEditingThis = editingLessonId === svc.id;
                        return (
                          <div key={svc.id} className="p-4 sm:p-5 space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[10px] font-bold uppercase tracking-wider">
                                    {svc.category}
                                  </span>
                                  {svc.subcategory && (
                                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                                      {svc.subcategory}
                                    </span>
                                  )}
                                </div>
                                <h3 className="font-display font-bold text-base text-slate-900">
                                  {svc.title}
                                </h3>
                                {svc.shortDescription && (
                                  <p className="text-xs text-slate-500">
                                    {svc.shortDescription}
                                  </p>
                                )}
                                <div className="flex flex-wrap gap-2 pt-1">
                                  {svc.options.map((opt) => (
                                    <span
                                      key={opt.id}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 tabular-nums"
                                    >
                                      <span>{opt.durationMinutes} min</span>
                                      <span className="text-emerald-400">·</span>
                                      <span>{formatPrice(opt.priceCents)}</span>
                                    </span>
                                  ))}
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={savingLesson}
                                  onClick={() => {
                                    if (isEditingThis) {
                                      setEditingLessonId(null);
                                      setLessonErrorMsg(null);
                                    } else {
                                      startEditLessonOffering(svc);
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                                    isEditingThis
                                      ? "bg-brand-50 border-brand-300 text-brand-800"
                                      : "text-brand-700 hover:bg-brand-50 border-transparent hover:border-brand-200"
                                  }`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  {isEditingThis ? "Editing" : "Edit"}
                                </button>
                                <HoldToConfirmButton
                                  label="Remove"
                                  holdingLabel="Hold..."
                                  disabled={savingLesson}
                                  ariaLabel={`Hold to remove ${svc.title}`}
                                  onConfirm={() =>
                                    handleRemoveLessonOffering(svc.id)
                                  }
                                  icon={<Trash2 className="w-3.5 h-3.5" />}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-red-600 border border-transparent hover:border-red-200 hover:bg-red-50"
                                />
                              </div>
                            </div>

                            {/* In-Place Inline Lesson Editor */}
                            {isEditingThis && (
                              <div className="rounded-2xl bg-brand-50/60 border border-brand-200 p-4">
                                {renderLessonFields(
                                  `Editing ${svc.title}`,
                                  () => {
                                    setEditingLessonId(null);
                                    setLessonErrorMsg(null);
                                  }
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <CoachHowToGuide
                  title="How to use Lessons & prices"
                  steps={[
                    {
                      label: "Create Custom Lesson Types",
                      detail:
                        "Tap '+ Add lesson' to add each lesson you offer (e.g., Tumbling Private, Coed Stunt, Flyer Prep) with its own price and duration.",
                    },
                    {
                      label: "Offer Two Durations",
                      detail:
                        "Check 'Add a 2nd duration / price option' if you want parents to choose between two lengths (like 60 min vs. 90 min).",
                    },
                    {
                      label: "Edit In-Place",
                      detail:
                        "Tap 'Edit' on any lesson card to update its price or description right there — changes go live immediately.",
                    },
                  ]}
                />
              </div>
            );
          })()}

          {/* ---- TAB 4: NOTIFICATIONS & BILLING (plus Public Profile & Rules) ---- */}
          {coachTab === "notifications" && (
            <div className="space-y-5">
              <PushNotificationToggle audience="coach" />

              {coachIsPro ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* Automated Email Notification Controls */}
                  <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                          <Bell className="w-4 h-4 text-brand-600 shrink-0" />
                          Email Notifications
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Automated Resend booking emails for you and parents
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-[10px] font-bold">
                        Pro
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 overflow-hidden">
                      {(
                        [
                          {
                            key: "bookingConfirmation",
                            title: "Booking confirmation",
                            desc: "Send confirmation & payment notes to parents.",
                          },
                          {
                            key: "coachAlert",
                            title: "Coach alert",
                            desc: "Email you immediately when an athlete books.",
                          },
                          {
                            key: "cancellation",
                            title: "Cancellation notice",
                            desc: "Notify both sides if a reservation is cancelled.",
                          },
                          {
                            key: "dailyScheduleDigest",
                            title: "Morning schedule digest",
                            desc: "Receive your full day's lesson lineup each morning when you have sessions.",
                          },
                          {
                            key: "reminder24h",
                            title: "Smart athlete reminders",
                            desc: "Afternoon lessons reminded that morning; morning lessons reminded the night before.",
                          },
                        ] as {
                          key: keyof CoachNotificationSettings;
                          title: string;
                          desc: string;
                        }[]
                      ).map((item) => {
                        const checked =
                          profileForm.notificationSettings[item.key] ?? true;
                        return (
                          <label
                            key={item.key}
                            className="flex items-center justify-between gap-3 px-3.5 py-3 bg-white hover:bg-slate-50/70 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-bold text-slate-900">
                                {item.title}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {item.desc}
                              </p>
                            </div>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setProfileForm((p) => ({
                                  ...p,
                                  notificationSettings: {
                                    ...p.notificationSettings,
                                    [item.key]: e.target.checked,
                                  },
                                }))
                              }
                              className="w-5 h-5 rounded border-slate-300 text-brand-600 focus:ring-brand-500 shrink-0"
                            />
                          </label>
                        );
                      })}
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Reply-To email (where parent replies go)
                      </label>
                      <input
                        type="email"
                        value={profileForm.replyToEmail}
                        onChange={(e) =>
                          setProfileForm((p) => ({
                            ...p,
                            replyToEmail: e.target.value,
                          }))
                        }
                        placeholder={activeCoach.email}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                    </div>

                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={savingNotifications}
                        onClick={handleSaveNotificationSettings}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-sm disabled:opacity-70 transition-colors"
                      >
                        <Save className="w-4 h-4" />
                        {savingNotifications
                          ? "Saving..."
                          : "Save notification settings"}
                      </button>
                      {notificationsSavedMsg && (
                        <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
                          ✓ {notificationsSavedMsg}
                        </p>
                      )}
                      {notificationsErrorMsg && (
                        <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
                          {notificationsErrorMsg}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Plan & Billing Card */}
                  <ProBillingCard
                    coach={activeCoach}
                    onOpenBillingPortal={handleOpenBillingPortal}
                    loading={billingPortalLoading}
                    toastMsg={billingPortalMsg}
                    errorMsg={billingPortalError}
                  />
                </div>
              ) : (
                <ProLockedSection
                  title="Automated Email Notifications ($10/month Pro)"
                  description="Upgrade to CheerSphere Pro ($10/month) to automatically email parents and athletes confirmations, coach alerts, cancellations, and 24-hour reminders with your custom Reply-To address."
                  features={[
                    "Booking confirmation emails with payment notes",
                    "Instant new-booking & unpaid-flag coach alerts",
                    "Automatic cancellation emails to both sides",
                    "24-hour lesson reminders & custom Reply-To",
                  ]}
                  coachName={activeCoach.name}
                  coachEmail={activeCoach.email}
                />
              )}

              {isAdmin && (
                <AdminEmailTesterCard
                  coachId={activeCoach.id}
                  coachName={activeCoach.name}
                  defaultRecipient={authEmail || "sorriv@gmail.com"}
                  authFetch={authFetch}
                />
              )}

              <div className="space-y-3">
                <div>
                  <h2 className="font-display font-bold text-base text-slate-900">
                    Public Profile &amp; Account Settings
                  </h2>
                  <p className="text-xs text-slate-500">
                    Photo, bio, credentials, booking lead time, and alert email.
                  </p>
                </div>
              <form
                onSubmit={handleSaveCoachProfile}
                className="space-y-3.5"
              >
                {/* Section 1: Public Profile */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenProfileSections((s) => ({
                        ...s,
                        publicProfile: !s.publicProfile,
                      }))
                    }
                    className="w-full px-5 py-4 flex items-center justify-between gap-2 text-left hover:bg-slate-50/70 transition-colors"
                  >
                    <div>
                      <h2 className="font-display font-bold text-sm sm:text-base text-slate-900">
                        Public profile
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Photo, bio, city &amp; credentials · visible to parents
                      </p>
                    </div>
                    {openProfileSections.publicProfile ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>

                  {openProfileSections.publicProfile && (
                    <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-5">
                      {/* Coach Photo Uploader */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                        <CoachAvatar
                          coach={{
                            ...activeCoach,
                            photoUrl: profileForm.photoUrl || undefined,
                          }}
                          size="xl"
                          shape="rounded"
                        />
                        <div className="flex-1 space-y-2">
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              Coach Profile Photo
                            </p>
                            <p className="text-xs text-slate-500">
                              Upload a clear headshot or action photo. Shown on
                              /coaches, /book, and your shareable profile link.
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2.5">
                            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-brand-50 border border-slate-200 hover:border-brand-300 text-xs font-semibold text-brand-700 cursor-pointer shadow-xs transition-colors">
                              <Camera className="w-3.5 h-3.5" />
                              {uploadingPhoto ? "Processing..." : "Upload Photo"}
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleCoachPhotoSelect}
                                className="hidden"
                              />
                            </label>
                            {profileForm.photoUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setProfileForm((p) => ({ ...p, photoUrl: "" }))
                                }
                                className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                              >
                                Remove Photo
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Headline
                          </label>
                          <input
                            type="text"
                            value={profileForm.headline}
                            onChange={(e) =>
                              setProfileForm((p) => ({
                                ...p,
                                headline: e.target.value,
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Coach Bio
                          </label>
                          <textarea
                            rows={3}
                            value={profileForm.bio}
                            onChange={(e) =>
                              setProfileForm((p) => ({
                                ...p,
                                bio: e.target.value,
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Home City
                          </label>
                          <input
                            type="text"
                            value={profileForm.city}
                            onChange={(e) =>
                              setProfileForm((p) => ({
                                ...p,
                                city: e.target.value,
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            State
                          </label>
                          <input
                            type="text"
                            value={profileForm.state}
                            onChange={(e) =>
                              setProfileForm((p) => ({
                                ...p,
                                state: e.target.value,
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Instagram Handle
                          </label>
                          <input
                            type="text"
                            value={profileForm.instagram}
                            onChange={(e) =>
                              setProfileForm((p) => ({
                                ...p,
                                instagram: e.target.value,
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Certifications (comma-separated)
                          </label>
                          <input
                            type="text"
                            value={profileForm.certifications}
                            onChange={(e) =>
                              setProfileForm((p) => ({
                                ...p,
                                certifications: e.target.value,
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Specialties (comma-separated)
                          </label>
                          <input
                            type="text"
                            value={profileForm.specialties}
                            onChange={(e) =>
                              setProfileForm((p) => ({
                                ...p,
                                specialties: e.target.value,
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Section 2: Booking Rules & Links */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenProfileSections((s) => ({
                        ...s,
                        bookingRules: !s.bookingRules,
                      }))
                    }
                    className="w-full px-5 py-4 flex items-center justify-between gap-2 text-left hover:bg-slate-50/70 transition-colors"
                  >
                    <div>
                      <h2 className="font-display font-bold text-sm sm:text-base text-slate-900">
                        Booking rules &amp; links
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Lead time, cancellation policy &amp; external booking
                        link
                      </p>
                    </div>
                    {openProfileSections.bookingRules ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>

                  {openProfileSections.bookingRules && (
                    <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div className="md:col-span-3">
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Cancellation Policy (Unified Across CheerSphere)
                          </label>
                          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed">
                            {CANCELLATION_POLICY.shortSummary}{" "}
                            <Link
                              href="/cancellation-policy"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-brand-600 hover:underline"
                            >
                              View full policy
                            </Link>
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            Booking Lead Time (hrs)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={72}
                            value={profileForm.leadTimeHours}
                            onChange={(e) =>
                              setProfileForm((p) => ({
                                ...p,
                                leadTimeHours: Number(e.target.value),
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          External Booking Link (Optional — Acuity, Calendly,
                          Square)
                        </label>
                        <input
                          type="url"
                          value={profileForm.externalBookingUrl}
                          onChange={(e) =>
                            setProfileForm((p) => ({
                              ...p,
                              externalBookingUrl: e.target.value,
                            }))
                          }
                          placeholder="Leave blank to use CheerSphere's built-in booking calendar"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                        />
                        <p className="text-[11px] text-slate-500 mt-1">
                          Paste a URL here only if you want &ldquo;Book&rdquo;
                          buttons to send families to your external booking site.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Section 3: Account Alert Email (Private) */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenProfileSections((s) => ({
                        ...s,
                        notifications: !s.notifications,
                      }))
                    }
                    className="w-full px-5 py-4 flex items-center justify-between gap-2 text-left hover:bg-slate-50/70 transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-display font-bold text-sm sm:text-base text-slate-900">
                          Account email
                        </h2>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                          <Lock className="w-2.5 h-2.5" />
                          Private
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Primary contact email for your coach account
                      </p>
                    </div>
                    {openProfileSections.notifications ? (
                      <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>

                  {openProfileSections.notifications && (
                    <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-2">
                      <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Bell className="w-3.5 h-3.5 text-brand-600" />
                        Coach Email
                      </label>
                      <input
                        type="email"
                        value={profileForm.email}
                        onChange={(e) =>
                          setProfileForm((p) => ({
                            ...p,
                            email: e.target.value,
                          }))
                        }
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                      />
                      <p className="text-[11px] text-slate-500">
                        Not displayed on your public profile.
                      </p>
                    </div>
                  )}
                </div>

                {/* Single Primary Save Button */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-sm disabled:opacity-75 transition-all active:scale-[0.98]"
                  >
                    {savingProfile ? (
                      <>
                        <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" />
                        Save coach settings
                      </>
                    )}
                  </button>
                  {profileSavedMsg && (
                    <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3.5 py-2 rounded-xl">
                      ✓ {profileSavedMsg}
                    </p>
                  )}
                </div>
              </form>
              </div>
            </div>
          )}

          {/* ---- TAB 2: SCHEDULE & CALENDAR (Weekly hours, Time off & Pop-Ups free; Calendar sync Pro $10/mo) ---- */}
          {coachTab === "schedule" && (
            <div className="space-y-4">
              {/* 4-Way Sub-Tab Switcher: 2×2 grid on mobile (<md), gliding strip on desktop */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                {/* Mobile 2×2 Sub-Grid */}
                <div
                  role="tablist"
                  aria-label="Schedule sections"
                  className="grid grid-cols-2 gap-1.5 bg-slate-200/75 p-1 rounded-2xl md:hidden"
                >
                  {(
                    [
                      {
                        value: "weekly" as const,
                        label: `Weekly (${activeCoach.schedule?.length || 0})`,
                      },
                      {
                        value: "timeoff" as const,
                        label: `Time off${
                          activeCoach.blockedDates?.length
                            ? ` (${activeCoach.blockedDates.length})`
                            : ""
                        }`,
                      },
                      {
                        value: "calendar" as const,
                        label: "Calendar sync",
                        locked: !coachIsPro,
                      },
                      {
                        value: "events" as const,
                        label: "Pop-Ups",
                        sparkle: true,
                      },
                    ] as const
                  ).map((item) => {
                    const active = availabilitySubTab === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setAvailabilitySubTab(item.value)}
                        className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs transition-all inline-flex items-center justify-center gap-1.5 ${
                          active
                            ? "bg-white text-brand-700 font-bold shadow-sm"
                            : "text-slate-700 font-semibold hover:text-slate-900"
                        }`}
                      >
                        {"sparkle" in item && item.sparkle && (
                          <Sparkles
                            className={`w-3.5 h-3.5 shrink-0 ${
                              active ? "text-brand-600" : "text-slate-500"
                            }`}
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">{item.label}</span>
                        {"locked" in item && item.locked && (
                          <Lock
                            className="w-3 h-3 opacity-70 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Desktop Gliding Strip */}
                <div className="hidden md:block">
                <SegmentedGlide
                  value={availabilitySubTab}
                  onChange={setAvailabilitySubTab}
                  className="w-auto"
                  options={[
                    {
                      value: "weekly",
                      label: (
                        <span>
                          Weekly ({activeCoach.schedule?.length || 0})
                        </span>
                      ),
                    },
                    {
                      value: "timeoff",
                      label: (
                        <span>
                          Time off
                          {activeCoach.blockedDates?.length
                            ? ` (${activeCoach.blockedDates.length})`
                            : ""}
                        </span>
                      ),
                    },
                    {
                      value: "calendar",
                      label: (
                        <span className="inline-flex items-center gap-1">
                          Calendar sync
                          {!coachIsPro && <Lock className="w-3 h-3 opacity-70" />}
                        </span>
                      ),
                    },
                    {
                      value: "events",
                      label: (
                        <span className="inline-flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                          Pop-Ups
                        </span>
                      ),
                    },
                  ]}
                />
                </div>

                {availabilitySubTab === "weekly" && (
                  <button
                    type="button"
                    onClick={() => setShowAddTimeBlockForm((v) => !v)}
                    className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-all shrink-0 ${
                      showAddTimeBlockForm
                        ? "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200"
                        : "bg-brand-600 hover:bg-brand-700 text-white"
                    }`}
                  >
                    {showAddTimeBlockForm ? (
                      <>
                        <X className="w-4 h-4" />
                        Close
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        Add time block
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* SUB-TAB 3: CALENDAR SYNC */}
              {availabilitySubTab === "calendar" && !coachIsPro && (
                <ProLockedSection
                  title="Apple & Google Calendar Sync ($10/month Pro)"
                  description="Upgrade to CheerSphere Pro ($10/month) to auto-sync CheerSphere lessons to Apple or Google Calendar and block off busy times automatically. Weekly hours, time off, and pop-ups are always free."
                  features={[
                    "1-tap Apple Calendar & Google Calendar (.ics) feed",
                    "2-way busy-time sync to prevent double-bookings",
                    "Automated booking & 24-hour reminder emails included",
                    "Cancel anytime via Stripe Customer Portal",
                  ]}
                  coachName={activeCoach.name}
                  coachEmail={activeCoach.email}
                />
              )}

              {availabilitySubTab === "calendar" && coachIsPro && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* 1. Show CheerSphere bookings on my calendar */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link2 className="w-4 h-4 text-brand-600" />
                      <h2 className="font-display font-bold text-sm sm:text-base text-slate-900">
                        Show CheerSphere bookings on my calendar
                      </h2>
                      {(subscribedCalendars.apple || subscribedCalendars.google) && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          Connected (
                          {[
                            subscribedCalendars.apple ? "Apple" : "",
                            subscribedCalendars.google ? "Google" : "",
                          ]
                            .filter(Boolean)
                            .join(" & ")}
                          )
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowExportCalGuide((v) => !v)}
                      className="text-[11px] font-semibold text-brand-600 hover:underline"
                    >
                      {showExportCalGuide ? "Hide instructions" : "How to set up"}
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Subscribe once so every new CheerSphere lesson automatically
                    appears on your Apple or Google Calendar (and removes itself
                    if cancelled).
                  </p>
                  {showExportCalGuide && (
                    <ul className="rounded-xl bg-brand-50/70 border border-brand-200 p-3 text-[11px] text-brand-950 space-y-1.5">
                      <li>
                        <strong>iPhone / Apple Calendar:</strong> Tap{" "}
                        <strong>Apple Calendar (1-Tap)</strong> below and hit{" "}
                        <strong>Subscribe</strong>. Done!
                      </li>
                      <li>
                        <strong>Google Calendar:</strong> Tap{" "}
                        <strong>Copy Link for Google Calendar</strong>, open{" "}
                        <code>calendar.google.com</code> in a web browser → click{" "}
                        <strong>+</strong> next to <em>Other calendars</em> →{" "}
                        <strong>From URL</strong> → paste the link and click{" "}
                        <strong>Add calendar</strong>.
                      </li>
                    </ul>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={`webcal://${
                        typeof window !== "undefined"
                          ? window.location.host
                          : "www.cheersphere.net"
                      }/api/coaches/${activeCoach.slug}/calendar.ics`}
                      onClick={() => markCalendarSubscribed("apple")}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition-colors"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      Apple Calendar (1-Tap)
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyCalendarFeed}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-brand-50 border border-slate-200 hover:border-brand-300 text-brand-700 text-xs font-semibold transition-colors"
                    >
                      {copiedFeed ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Copied Link!
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy Calendar Link (Google / Apple)
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* 2. Block bookable times from Google Calendar */}
                <form
                  onSubmit={handleSaveExternalCalendarIcs}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <CalendarOff className="w-4 h-4 text-indigo-600" />
                      <h2 className="font-display font-bold text-sm sm:text-base text-slate-900">
                        Block bookable times from Google Calendar
                      </h2>
                      {activeCoach.externalCalendarIcsUrl && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          Connected
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCalGuide((v) => !v)}
                      className="text-[11px] font-semibold text-brand-600 hover:underline"
                    >
                      {showCalGuide ? "Hide instructions" : "How to set up (3 steps)"}
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Add a practice, school, or personal event to your Google
                    Calendar and CheerSphere automatically removes those times
                    from your open slots.
                  </p>
                  <p className="text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                    Tip: Mark events <strong>Busy</strong> to block regular
                    weekly hours (events marked Free stay bookable). Pop-Up
                    Clinics stay open by default and show a warning if an event
                    overlaps.
                  </p>

                  {showCalGuide && (
                    <ol className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3 text-[11px] text-indigo-950 space-y-1.5 list-decimal list-inside">
                      <li>
                        Open{" "}
                        <a
                          href="https://calendar.google.com/calendar/u/0/r/settings"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold underline text-indigo-700"
                        >
                          Google Calendar Settings
                        </a>{" "}
                        on a <strong>computer</strong> (on iPhone Safari, tap
                        the address bar icon →{" "}
                        <strong>Request Desktop Website</strong> — the mobile
                        app hides this menu).
                      </li>
                      <li>
                        On the left sidebar under{" "}
                        <strong>Settings for my calendars</strong>, click your
                        name / main calendar.
                      </li>
                      <li>
                        Scroll down to <strong>Integrate calendar</strong> →
                        copy{" "}
                        <strong>Secret address in iCal format</strong> (ends in{" "}
                        <code>.ics</code>) and paste it below!
                      </li>
                    </ol>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={externalIcsInput}
                      onChange={(e) => setExternalIcsInput(e.target.value)}
                      placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 focus:bg-white"
                    />
                    <button
                      type="submit"
                      disabled={savingExternalIcs}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0 disabled:opacity-60"
                    >
                      {savingExternalIcs ? "Saving..." : "Save Sync"}
                    </button>
                  </div>
                  {externalIcsErrorMsg && (
                    <p className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-1.5 rounded-lg">
                      {externalIcsErrorMsg}
                    </p>
                  )}
                  {externalIcsSavedMsg && (
                    <p className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                      {externalIcsSavedMsg}
                    </p>
                  )}

                  {activeCoach.externalCalendarIcsUrl && (
                    <div className="pt-3 border-t border-slate-100 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-900">
                            Upcoming Calendar Conflicts (Next 30 Days)
                          </span>
                          {!loadingCalendarConflicts &&
                            calendarConflicts.length > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                                <AlertTriangle className="w-3 h-3" />
                                {calendarConflicts.length} blocking
                              </span>
                            )}
                        </div>
                        <button
                          type="button"
                          disabled={loadingCalendarConflicts}
                          onClick={() =>
                            loadCalendarConflicts(activeCoach.id, true)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 disabled:opacity-60 shrink-0"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${
                              loadingCalendarConflicts ? "animate-spin" : ""
                            }`}
                          />
                          Refresh
                        </button>
                      </div>

                      {loadingCalendarConflicts ? (
                        <p className="text-xs text-slate-500">
                          Checking your calendar...
                        </p>
                      ) : calendarConflictsError ? (
                        <p className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-1.5 rounded-lg">
                          {calendarConflictsError}
                        </p>
                      ) : calendarConflicts.length === 0 ? (
                        <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          No calendar events are blocking your weekly hours over
                          the next 30 days.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          <ul className="divide-y divide-amber-100 rounded-xl border border-amber-200/80 bg-amber-50/50 overflow-hidden">
                            {calendarConflicts.slice(0, 12).map((c, idx) => {
                              const [cy, cm, cd] = c.date
                                .split("-")
                                .map(Number);
                              const dateLabel = new Date(
                                cy,
                                cm - 1,
                                cd
                              ).toLocaleDateString("en-US", {
                                weekday: "short",
                                month: "short",
                                day: "numeric",
                              });
                              const fmtMin = (m: number) =>
                                formatTime12h(
                                  `${Math.floor(m / 60)
                                    .toString()
                                    .padStart(2, "0")}:${(m % 60)
                                    .toString()
                                    .padStart(2, "0")}`
                                );
                              return (
                                <li
                                  key={`${c.date}-${c.startMin}-${c.endMin}-${idx}`}
                                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                                >
                                  <span className="font-semibold text-slate-900 truncate min-w-0">
                                    {c.summary}
                                  </span>
                                  <span className="text-[11px] font-medium text-amber-900 whitespace-nowrap shrink-0">
                                    {dateLabel} ·{" "}
                                    {c.allDay
                                      ? "All day"
                                      : `${fmtMin(c.startMin)}–${fmtMin(
                                          c.endMin
                                        )}`}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                          {calendarConflicts.length > 12 && (
                            <p className="text-[11px] text-slate-500">
                              Showing first 12 of {calendarConflicts.length}{" "}
                              conflicts.
                            </p>
                          )}
                          <p className="text-[11px] text-slate-500 leading-relaxed">
                            To keep any of these times open, set that event to{" "}
                            <strong>Show As: Free</strong> in Google or Apple
                            Calendar. Pop-Up Clinics stay open unless you turn
                            on personal calendar blocking for that clinic.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </form>
              </div>
              )}

              {/* SUB-TAB 1: WEEKLY HOURS (Default!) */}
              {availabilitySubTab === "weekly" && (
              <div className="flex flex-col gap-5">
              {/* Current Schedule Blocks */}
              <div className="order-2 bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100">
                  <h2 className="font-display font-bold text-base text-slate-900">
                    Weekly hours
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Parents booking on /book see open slots from these blocks
                    minus existing reservations and time off.
                  </p>
                </div>

                {!activeCoach.schedule || activeCoach.schedule.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No weekly availability blocks set yet. Add one on the right.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {activeCoach.schedule.map((rule, idx) => {
                      const loc = locations.find(
                        (l) => l.id === rule.locationId
                      );
                      const isEditing = editingRuleIdx === idx;
                      const editInvalid =
                        timeStrToMinutes(editRuleForm.endTime) <=
                        timeStrToMinutes(editRuleForm.startTime);

                      if (isEditing) {
                        return (
                          <div
                            key={`edit-${idx}`}
                            className="px-6 py-4 bg-brand-50/40 space-y-3"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                  Day
                                </label>
                                <select
                                  value={editRuleForm.dayOfWeek}
                                  onChange={(e) =>
                                    setEditRuleForm((f) => ({
                                      ...f,
                                      dayOfWeek: Number(e.target.value),
                                    }))
                                  }
                                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                                >
                                  {DAY_NAMES.map((day, dIdx) => (
                                    <option key={day} value={dIdx}>
                                      {day}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                  Start Time
                                </label>
                                <input
                                  type="time"
                                  step={60}
                                  value={editRuleForm.startTime}
                                  onChange={(e) =>
                                    setEditRuleForm((f) => ({
                                      ...f,
                                      startTime: e.target.value,
                                    }))
                                  }
                                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                  End Time
                                </label>
                                <input
                                  type="time"
                                  step={60}
                                  value={editRuleForm.endTime}
                                  onChange={(e) =>
                                    setEditRuleForm((f) => ({
                                      ...f,
                                      endTime: e.target.value,
                                    }))
                                  }
                                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Gym Location
                              </label>
                              <select
                                value={editRuleForm.locationId}
                                onChange={(e) =>
                                  setEditRuleForm((f) => ({
                                    ...f,
                                    locationId: e.target.value,
                                  }))
                                }
                                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                              >
                                {(activeCoach.locationIds || []).length >= 2 && (
                                  <option value="__any__">
                                    Either of My Gyms (1st booking locks day)
                                  </option>
                                )}
                                {locations
                                  .filter(
                                    (l) =>
                                      (activeCoach.locationIds || []).includes(
                                        l.id
                                      ) ||
                                      (activeCoach.schedule || []).some(
                                        (r) => r.locationId === l.id
                                      )
                                  )
                                  .map((l) => (
                                    <option key={l.id} value={l.id}>
                                      {l.name} ({l.city}, {l.state})
                                    </option>
                                  ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Skills Offered (Only skills you&apos;ve priced)
                              </label>
                              <div className="flex flex-wrap gap-1.5">
                                {coachPricedCategories.map((catName) => {
                                  const active =
                                    editRuleForm.skills.includes(catName);
                                  return (
                                    <button
                                      key={catName}
                                      type="button"
                                      onClick={() =>
                                        setEditRuleForm((f) => ({
                                          ...f,
                                          skills: active
                                            ? f.skills.filter(
                                                (s) => s !== catName
                                              )
                                            : [...f.skills, catName],
                                        }))
                                      }
                                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                        active
                                          ? "bg-brand-50 border-brand-500 text-brand-700"
                                          : "bg-white border-slate-200 text-slate-600"
                                      }`}
                                    >
                                      {active ? "✓ " : "+ "}
                                      {catName}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {editInvalid && (
                              <p className="text-[11px] font-semibold text-red-600">
                                End time must be after start time.
                              </p>
                            )}
                            {scheduleErrorMsg && (
                              <p className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">
                                {scheduleErrorMsg}
                              </p>
                            )}

                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={savingSchedule || editInvalid}
                                onClick={() => handleSaveEditScheduleRule(idx)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold disabled:opacity-60"
                              >
                                <Save className="w-3.5 h-3.5" />
                                {savingSchedule ? "Saving..." : "Save Changes"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingRuleIdx(null)}
                                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={`${rule.dayOfWeek}-${rule.startHour}-${rule.locationId}-${idx}`}
                          className="px-6 py-4 flex items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              {DAY_NAMES[rule.dayOfWeek]} ·{" "}
                              {formatTime12h(
                                ruleToTime24(rule.startHour, rule.startTime)
                              )}{" "}
                              –{" "}
                              {formatTime12h(
                                ruleToTime24(rule.endHour, rule.endTime)
                              )}
                            </p>
                            <p className="text-xs font-medium text-slate-700 mt-0.5">
                              {rule.locationId === "__any__" ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <span>Either of My Gyms</span>
                                  <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold">
                                    1st Booking Locks Gym for Day
                                  </span>
                                </span>
                              ) : loc ? (
                                loc.name
                              ) : (
                                rule.locationId
                              )}
                              {loc?.id.startsWith("custom-") && (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                                  Rented / Custom
                                </span>
                              )}
                            </p>
                            {loc?.address && (
                              <p className="text-[11px] text-slate-500">
                                {loc.address}
                              </p>
                            )}
                            {rule.skills && rule.skills.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mt-1.5">
                                {rule.skills.map((sk) => (
                                  <span
                                    key={sk}
                                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-50 text-brand-700"
                                  >
                                    {sk}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={savingSchedule}
                              onClick={() => startEditScheduleRule(idx, rule)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-brand-700 hover:bg-brand-50 border border-transparent hover:border-brand-200"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={savingSchedule}
                              onClick={() => handleRemoveScheduleRule(idx)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Add Availability Block Form (Hidden behind "+ Add time block" button) */}
              {showAddTimeBlockForm && (
              <form
                onSubmit={(e) => {
                  handleAddScheduleRule(e);
                  setShowAddTimeBlockForm(false);
                }}
                className="order-1 bg-white rounded-2xl border border-brand-200 shadow-card p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-base text-slate-900">
                    Add weekly time block
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddTimeBlockForm(false)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                    aria-label="Close add time block form"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Day of Week
                  </label>
                  <select
                    value={newRuleDay}
                    onChange={(e) => setNewRuleDay(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {DAY_NAMES.map((day, idx) => (
                      <option key={day} value={idx}>
                        {day}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Start Time
                    </label>
                    <input
                      type="time"
                      step={60}
                      required
                      value={newRuleStart}
                      onChange={(e) => setNewRuleStart(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      End Time
                    </label>
                    <input
                      type="time"
                      step={60}
                      required
                      value={newRuleEnd}
                      onChange={(e) => setNewRuleEnd(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 -mt-2">
                  Pick any exact start &amp; end time (e.g., 1:15 PM – 5:45 PM)
                  using your phone&apos;s clock wheel or keyboard.
                </p>

                <GymPicker
                  label="Gym Location *"
                  allLocations={locations}
                  selectedLocationId={newRuleLocationId}
                  onSelectLocationId={(id) => {
                    setNewRuleLocationId(id);
                    setCustomGymError(null);
                  }}
                  allowEitherGym={(activeCoach.locationIds || []).length >= 2}
                  showWaiverNote
                  customGym={customGym}
                  onChangeCustomGym={(next) =>
                    setCustomGym({
                      name: next.name,
                      streetAddress: next.streetAddress,
                      city: next.city,
                      state: next.state,
                      zip: next.zip || "",
                      waiverNote: next.waiverNote || "",
                    })
                  }
                  errorMessage={customGymError}
                />

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Skills Offered During This Block
                  </label>
                  {coachPricedCategories.length === 0 ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                      Add at least one lesson &amp; price first so parents know
                      what they can book.{" "}
                      <button
                        type="button"
                        onClick={() => setCoachTab("payments")}
                        className="font-bold underline text-amber-950"
                      >
                        Go to Payments &amp; Lesson Rates →
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-1.5">
                        {coachPricedCategories.map((catName) => {
                          const active = newRuleSkills.includes(catName);
                          return (
                            <button
                              key={catName}
                              type="button"
                              onClick={() =>
                                setNewRuleSkills((prev) =>
                                  active
                                    ? prev.filter((s) => s !== catName)
                                    : [...prev, catName]
                                )
                              }
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                                active
                                  ? "bg-brand-50 border-brand-500 text-brand-700"
                                  : "bg-white border-slate-200 text-slate-600"
                              }`}
                            >
                              {active ? "✓ " : "+ "}
                              {catName}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1.5">
                        Only showing skills you&apos;ve set prices for. Want to
                        offer another skill?{" "}
                        <button
                          type="button"
                          onClick={() => setCoachTab("payments")}
                          className="font-semibold text-brand-600 hover:underline"
                        >
                          Add a lesson &amp; price →
                        </button>
                      </p>
                    </>
                  )}
                </div>

                {timeStrToMinutes(newRuleEnd) <=
                  timeStrToMinutes(newRuleStart) && (
                  <p className="text-xs text-red-600 font-medium">
                    End time must be after start time.
                  </p>
                )}

                {scheduleErrorMsg && editingRuleIdx === null && (
                  <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
                    {scheduleErrorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={
                    savingSchedule ||
                    timeStrToMinutes(newRuleEnd) <=
                      timeStrToMinutes(newRuleStart)
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" />
                  {savingSchedule ? "Updating..." : "Add to Weekly Schedule"}
                </button>

                {scheduleSavedMsg && (
                  <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
                    {scheduleSavedMsg}
                  </p>
                )}
              </form>
              )}
            </div>
              )}

            {/* SUB-TAB 2: TIME OFF & BLOCKED DATES */}
            {availabilitySubTab === "timeoff" && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
                    <CalendarOff className="w-4 h-4 text-amber-600" />
                    Time Off &amp; Blocked Dates (Competitions, Travel &amp;
                    Vacations)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Block off specific dates without changing your recurring
                    weekly gym schedule. Parents won&apos;t see any slots on
                    blocked dates.
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleAddBlockedDate}
                className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
              >
                <div className="sm:w-48">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date to Block
                  </label>
                  <input
                    type="date"
                    required
                    value={blockDateInput}
                    onChange={(e) => setBlockDateInput(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reason (internal note for you)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Away at NCA Nationals, Holiday break, Personal day"
                    value={blockReasonInput}
                    onChange={(e) => setBlockReasonInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingBlock || !blockDateInput}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold shadow-sm disabled:opacity-60 shrink-0"
                >
                  <CalendarOff className="w-4 h-4" />
                  {savingBlock ? "Blocking..." : "Block Date"}
                </button>
              </form>

              {activeCoach.blockedDates &&
              activeCoach.blockedDates.length > 0 ? (
                <div className="flex flex-wrap gap-2.5 pt-1">
                  {activeCoach.blockedDates.map((bd) => (
                    <div
                      key={bd.date}
                      className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs"
                    >
                      <div>
                        <span className="font-bold text-amber-950">
                          {bd.date}
                        </span>
                        {bd.reason && (
                          <span className="text-amber-800 ml-1.5">
                            · {bd.reason}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={savingBlock}
                        onClick={() => handleRemoveBlockedDate(bd.date)}
                        className="text-amber-700 hover:text-red-700 font-semibold underline"
                      >
                        Unblock
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  No blocked dates set. All recurring weekly blocks are
                  currently open for parent bookings.
                </p>
              )}
            </div>
            )}

            {availabilitySubTab === "events" && (
              <CoachPopUpEventsTab
                activeCoach={activeCoach}
                allCoaches={coaches}
                allLocations={locations}
                isAdmin={isAdmin}
              />
            )}

            <CoachHowToGuide
              title="How to use Schedule & Calendar"
              steps={[
                {
                  label: "Weekly Hours",
                  detail:
                    "Tap '+ Add time block' to set your recurring weekly hours and gyms, or tap 'Edit' on any day to adjust it in place.",
                },
                {
                  label: "Time Off",
                  detail:
                    "Switch to 'Time off' to block competition weekends, travel, or personal days without changing your normal weekly hours.",
                },
                {
                  label: "Calendar Sync",
                  detail:
                    "Switch to 'Calendar sync' to push CheerSphere lessons to Apple/Google Calendar or auto-block Busy events from Google Calendar.",
                },
                {
                  label: "Pop-Ups & Travel Trips",
                  detail:
                    "Switch to 'Pop-Ups' to create multi-coach clinics or travel lesson days with their own shareable parent booking link.",
                },
              ]}
            />
            </div>
          )}
        </div>
        );
      })()}
    </div>
  );
}
