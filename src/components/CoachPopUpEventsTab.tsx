"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  HelpCircle,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  Booking,
  Coach,
  GymLocation,
  PopUpCoachCustomOffer,
  PopUpEvent,
  PopUpEventFormat,
  PopUpTimeBlock,
  SkillCategory,
} from "@/lib/types";
import { formatPrice, SKILL_CATEGORIES } from "@/lib/data";
import {
  formatTime12h,
  getPopUpCoachWindowForDate,
  getPopUpCoachWindowsForDate,
  getPopUpEventDates,
  toMinutes,
} from "@/lib/availability";
import { authFetch } from "@/lib/authFetch";
import { HoldToConfirmButton } from "./HoldToConfirmButton";
import { SegmentedGlide } from "./SegmentedGlide";

interface CalendarBusyConflict {
  date: string;
  startMin: number;
  endMin: number;
  allDay?: boolean;
  summary?: string;
}

function formatMinutes12h(min: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, min));
  const h = Math.floor(clamped / 60) % 24;
  const m = clamped % 60;
  return formatTime12h(
    `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`
  );
}

function findOverlappingBusyBlocks(
  busyBlocks: CalendarBusyConflict[],
  dateWindows: Array<{ date: string; windows: PopUpTimeBlock[] }>
): CalendarBusyConflict[] {
  if (!busyBlocks.length || !dateWindows.length) return [];
  const seen = new Set<string>();
  const matches: CalendarBusyConflict[] = [];
  for (const { date, windows } of dateWindows) {
    if (!windows.length) continue;
    for (const b of busyBlocks) {
      if (b.date !== date) continue;
      const overlaps = windows.some((w) => {
        const wStart = toMinutes(w.startTime);
        const wEnd = toMinutes(w.endTime);
        return b.startMin < wEnd && b.endMin > wStart;
      });
      if (!overlaps) continue;
      const summary = b.summary || "Busy event";
      const key = `${b.date}|${b.startMin}|${b.endMin}|${summary}`;
      if (seen.has(key)) continue;
      seen.add(key);
      matches.push({ ...b, summary });
    }
  }
  return matches.sort(
    (a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin
  );
}

type ScheduleDisplayRow =
  | { kind: "block"; index: number; startTime: string; endTime: string }
  | { kind: "break"; startTime: string; endTime: string };

function getScheduleWithBreaks(windows: PopUpTimeBlock[]): ScheduleDisplayRow[] {
  const sorted = [...windows].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  );
  const rows: ScheduleDisplayRow[] = [];
  sorted.forEach((w, idx) => {
    if (idx > 0 && sorted[idx - 1].endTime < w.startTime) {
      rows.push({
        kind: "break",
        startTime: sorted[idx - 1].endTime,
        endTime: w.startTime,
      });
    }
    rows.push({
      kind: "block",
      index: idx + 1,
      startTime: w.startTime,
      endTime: w.endTime,
    });
  });
  return rows;
}

function expandDateRange(startIso: string, endIso: string): string[] {
  if (!startIso) return [];
  if (!endIso || endIso <= startIso) return [startIso];
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = endIso.split("-").map(Number);
  const start = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  const out: string[] = [];
  const cur = new Date(start);
  let guard = 0;
  while (cur <= end && guard < 14) {
    const yyyy = cur.getFullYear();
    const mm = String(cur.getMonth() + 1).padStart(2, "0");
    const dd = String(cur.getDate()).padStart(2, "0");
    out.push(`${yyyy}-${mm}-${dd}`);
    cur.setDate(cur.getDate() + 1);
    guard += 1;
  }
  return out;
}

function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

interface CoachPopUpEventsTabProps {
  activeCoach: Coach;
  allCoaches: Coach[];
  allLocations: GymLocation[];
  isAdmin: boolean;
}

export function CoachPopUpEventsTab({
  activeCoach,
  allCoaches,
  allLocations,
  isAdmin,
}: CoachPopUpEventsTabProps) {
  const [events, setEvents] = useState<PopUpEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [showGuide, setShowGuide] = useState(false);

  // Create Pop-Up Clinic / Travel Trip Form State
  const [title, setTitle] = useState("");
  const [eventFormat, setEventFormat] =
    useState<PopUpEventFormat>("private_slots");
  const [maxAthletesPerSlot, setMaxAthletesPerSlot] = useState<string>("4");
  const [slotDurationMinutes, setSlotDurationMinutes] = useState<string>("60");
  const [slotIntervalMinutes, setSlotIntervalMinutes] = useState<number>(-1);
  const [priceDollars, setPriceDollars] = useState<string>("45");
  const [excludedCategories, setExcludedCategories] = useState<SkillCategory[]>(
    []
  );
  const [dateMode, setDateMode] = useState<"single" | "multi">("single");
  const [date, setDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [extraDates, setExtraDates] = useState<string[]>([]);
  const [extraDateInput, setExtraDateInput] = useState("");
  const [overrideWeeklyAvailability, setOverrideWeeklyAvailability] =
    useState(true);
  const [locationId, setLocationId] = useState<string>("");
  const [showNewGymForm, setShowNewGymForm] = useState(false);
  const [gymSearch, setGymSearch] = useState("");
  const [customGymName, setCustomGymName] = useState("");
  const [customStreet, setCustomStreet] = useState("");
  const [customCity, setCustomCity] = useState("");
  const [customState, setCustomState] = useState("");
  const [customZip, setCustomZip] = useState("");
  const [timeBlocks, setTimeBlocks] = useState<PopUpTimeBlock[]>([
    { startTime: "10:00", endTime: "16:00" },
  ]);
  const [selectedCoCoachIds, setSelectedCoCoachIds] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [waiverUrl, setWaiverUrl] = useState("");
  const [creating, setCreating] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [createdEventSlug, setCreatedEventSlug] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const eventsListRef = useRef<HTMLDivElement>(null);

  // Inline Edit My Hours & Clinic Offers State (supports split time blocks, per-coach slot spacing & clinic-only offers)
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [myBlocks, setMyBlocks] = useState<PopUpTimeBlock[]>([
    { startTime: "10:00", endTime: "16:00" },
  ]);
  const [mySlotInterval, setMySlotInterval] = useState<number>(0); // 0 = use clinic default
  const [myCustomOffers, setMyCustomOffers] = useState<PopUpCoachCustomOffer[]>(
    []
  );
  const [newOfferTitle, setNewOfferTitle] = useState("");
  const [newOfferDuration, setNewOfferDuration] = useState("30");
  const [newOfferPrice, setNewOfferPrice] = useState("40");
  const [myDayWindows, setMyDayWindows] = useState<
    Record<string, { startTime: string; endTime: string }>
  >({});
  const [savingSlot, setSavingSlot] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [clinicFilter, setClinicFilter] = useState<"upcoming" | "past">(
    "upcoming"
  );
  const [calendarBusyBlocks, setCalendarBusyBlocks] = useState<
    CalendarBusyConflict[]
  >([]);

  // Per-event scheduled attendees (Clinic Roster across all participating coaches)
  const [rosterByEvent, setRosterByEvent] = useState<Record<string, Booking[]>>(
    {}
  );
  const [rosterLoadingByEvent, setRosterLoadingByEvent] = useState<
    Record<string, boolean>
  >({});
  const [openRosterEventIds, setOpenRosterEventIds] = useState<
    Record<string, boolean>
  >({});
  const [rosterCoachFilter, setRosterCoachFilter] = useState<
    Record<string, string>
  >({});

  const computedSelectedDates =
    dateMode === "single"
      ? date
        ? [date]
        : []
      : Array.from(
          new Set([...expandDateRange(date, endDate), ...extraDates])
        ).sort();

  async function loadRosterForEvent(eventId: string) {
    setRosterLoadingByEvent((prev) => ({ ...prev, [eventId]: true }));
    try {
      const res = await authFetch(
        `/api/bookings?eventId=${encodeURIComponent(eventId)}`
      );
      if (res.ok) {
        const data = await res.json();
        setRosterByEvent((prev) => ({
          ...prev,
          [eventId]: Array.isArray(data.bookings) ? data.bookings : [],
        }));
      }
    } catch {
      // ignore
    } finally {
      setRosterLoadingByEvent((prev) => ({ ...prev, [eventId]: false }));
    }
  }

  async function loadEvents() {
    setLoading(true);
    try {
      const res = await authFetch(
        `/api/events?coachId=${encodeURIComponent(activeCoach.id)}`
      );
      if (res.ok) {
        const data = await res.json();
        const loaded: PopUpEvent[] = data.events || [];
        setEvents(loaded);
        // Load authorized attendee rosters for each clinic in parallel
        Promise.all(loaded.map((ev) => loadRosterForEvent(ev.id))).catch(
          () => {}
        );
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCoach.id]);

  useEffect(() => {
    let cancelled = false;
    if (!activeCoach.externalCalendarIcsUrl) {
      setCalendarBusyBlocks([]);
      return;
    }
    authFetch(
      `/api/coaches/${encodeURIComponent(activeCoach.id)}/calendar-conflicts`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.busyBlocks)) {
          setCalendarBusyBlocks(data.busyBlocks);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeCoach.id, activeCoach.externalCalendarIcsUrl]);

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    setFormMsg(null);
    setFormError(null);
    if (!title.trim() || computedSelectedDates.length === 0) {
      setFormError("Please enter an event name and at least one date.");
      return;
    }
    if (
      (!locationId || locationId === "__custom__") &&
      (!customGymName.trim() || !customCity.trim())
    ) {
      setFormError(
        "Please search and select a saved gym, or tap 'Don't see your gym? Add it here' to enter a new gym."
      );
      return;
    }
    setCreating(true);
    try {
      const parsedPriceCents =
        eventFormat !== "private_slots"
          ? Math.round((parseFloat(priceDollars) || 0) * 100)
          : undefined;
      if (eventFormat !== "private_slots" && (!parsedPriceCents || parsedPriceCents < 100)) {
        setFormError("Please enter a valid price per athlete (e.g., 45 or 75).");
        return;
      }

      const validBlocks = timeBlocks.filter(
        (b) => b.startTime && b.endTime && b.endTime > b.startTime
      );
      if (validBlocks.length === 0) {
        setFormError("Please enter at least one valid time block (end time after start time).");
        return;
      }

      const res = await authFetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          format: eventFormat,
          maxAthletesPerSlot:
            eventFormat === "private_slots"
              ? 1
              : Math.max(1, parseInt(maxAthletesPerSlot, 10) || (eventFormat === "general_admission" ? 30 : 4)),
          slotDurationMinutes:
            eventFormat === "small_group_slots"
              ? parseInt(slotDurationMinutes, 10) || 60
              : undefined,
          slotIntervalMinutes:
            eventFormat !== "general_admission"
              ? slotIntervalMinutes
              : undefined,
          priceCents: parsedPriceCents,
          excludedCategories:
            eventFormat === "private_slots" && excludedCategories.length > 0
              ? excludedCategories
              : undefined,
          date: computedSelectedDates[0],
          dates: computedSelectedDates,
          overrideWeeklyAvailability,
          locationId: locationId || "__custom__",
          customGymName: customGymName.trim(),
          customStreetAddress: customStreet.trim(),
          customCity: customCity.trim(),
          customState: customState.trim(),
          customZip: customZip.trim(),
          description: description.trim(),
          waiverUrl: waiverUrl.trim() || undefined,
          hostCoachId: activeCoach.id,
          coachIds: selectedCoCoachIds,
          defaultStartTime: validBlocks[0].startTime,
          defaultEndTime: validBlocks[0].endTime,
          timeBlocks: validBlocks,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Could not create pop-up event.");
        return;
      }
      setCreatedEventSlug(data.event.slug);
      setShowCreateForm(false);
      setFormMsg(
        `Created "${data.event.title}"! Tap Copy booking link below to share on Instagram or flyers.${
          overrideWeeklyAvailability
            ? " Weekly hours stay saved. Regular bookings are blocked on this date."
            : ""
        }`
      );
      setTitle("");
      setDate("");
      setEndDate("");
      setExtraDates([]);
      setExtraDateInput("");
      setLocationId("");
      setShowNewGymForm(false);
      setGymSearch("");
      setCustomGymName("");
      setCustomStreet("");
      setCustomCity("");
      setCustomState("");
      setCustomZip("");
      setDescription("");
      setWaiverUrl("");
      setSelectedCoCoachIds([]);
      setExcludedCategories([]);
      await loadEvents();
      setTimeout(() => {
        eventsListRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 80);
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveMyHours(evt: PopUpEvent) {
    setSavingSlot(true);
    try {
      const evtDates = getPopUpEventDates(evt);
      const validBlocks = myBlocks.filter(
        (b) => b.startTime && b.endTime && b.endTime > b.startTime
      );
      const res = await authFetch("/api/events", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: evt.id,
          action: "update_my_slot",
          coachId: activeCoach.id,
          startTime: validBlocks[0]?.startTime || "10:00",
          endTime: validBlocks[0]?.endTime || "16:00",
          timeBlocks: validBlocks.length > 0 ? validBlocks : undefined,
          slotIntervalMinutes: mySlotInterval,
          customOffers: myCustomOffers,
          dayWindows: evtDates.length > 1 ? myDayWindows : undefined,
        }),
      });
      if (res.ok) {
        setEditingEventId(null);
        await loadEvents();
      }
    } finally {
      setSavingSlot(false);
    }
  }

  async function handleAddCoachToEvent(eventId: string, coachIdToAdd: string) {
    if (!coachIdToAdd) return;
    await authFetch("/api/events", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: eventId,
        action: "add_coach",
        coachId: coachIdToAdd,
      }),
    });
    await loadEvents();
  }

  async function handleToggleCategoryOnEvent(
    evt: PopUpEvent,
    cat: SkillCategory
  ) {
    const current = evt.excludedCategories || [];
    const next = current.includes(cat)
      ? current.filter((c) => c !== cat)
      : [...current, cat];
    // Optimistically update in-place without triggering setLoading(true) so the page never jumps!
    setEvents((prev) =>
      prev.map((e) =>
        e.id === evt.id
          ? { ...e, excludedCategories: next.length > 0 ? next : undefined }
          : e
      )
    );
    const res = await authFetch("/api/events", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: evt.id,
        action: "update_event",
        excludedCategories: next,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.event) {
        setEvents((prev) =>
          prev.map((e) => (e.id === evt.id ? data.event : e))
        );
      }
    }
  }

  async function handleUpdateSlotInterval(evt: PopUpEvent, interval: number) {
    setEvents((prev) =>
      prev.map((e) =>
        e.id === evt.id ? { ...e, slotIntervalMinutes: interval } : e
      )
    );
    const res = await authFetch("/api/events", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: evt.id,
        action: "update_event",
        slotIntervalMinutes: interval,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.event) {
        setEvents((prev) =>
          prev.map((e) => (e.id === evt.id ? data.event : e))
        );
      }
    }
  }

  async function handleUpdateRespectExternalCalendar(
    evt: PopUpEvent,
    respect: boolean
  ) {
    setEvents((prev) =>
      prev.map((e) =>
        e.id === evt.id ? { ...e, respectExternalCalendar: respect } : e
      )
    );
    const res = await authFetch("/api/events", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: evt.id,
        action: "update_event",
        respectExternalCalendar: respect,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.event) {
        setEvents((prev) =>
          prev.map((e) => (e.id === evt.id ? data.event : e))
        );
      }
    }
  }

  // Full Event Edit State (Host can edit title, date, notes, waiver link & apply new split time blocks to all coaches without breaking the link!)
  const [editingFullEventId, setEditingFullEventId] = useState<string | null>(
    null
  );
  const [editEvtTitle, setEditEvtTitle] = useState("");
  const [editEvtDate, setEditEvtDate] = useState("");
  const [editEvtDesc, setEditEvtDesc] = useState("");
  const [editEvtWaiverUrl, setEditEvtWaiverUrl] = useState("");
  const [editEvtBlocks, setEditEvtBlocks] = useState<PopUpTimeBlock[]>([
    { startTime: "12:30", endTime: "15:30" },
  ]);
  const [applyBlocksToAll, setApplyBlocksToAll] = useState(true);
  const [savingFullEvent, setSavingFullEvent] = useState(false);

  async function handleSaveFullEvent(evtId: string) {
    setSavingFullEvent(true);
    try {
      const validBlocks = editEvtBlocks.filter(
        (b) => b.startTime && b.endTime && b.endTime > b.startTime
      );
      const res = await authFetch("/api/events", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: evtId,
          action: "update_event",
          title: editEvtTitle.trim(),
          date: editEvtDate,
          description: editEvtDesc.trim(),
          waiverUrl: editEvtWaiverUrl.trim(),
          applyTimeBlocksToAllCoaches:
            applyBlocksToAll && validBlocks.length > 0
              ? validBlocks
              : undefined,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.event) {
          setEvents((prev) =>
            prev.map((e) => (e.id === evtId ? data.event : e))
          );
        }
        setEditingFullEventId(null);
      }
    } finally {
      setSavingFullEvent(false);
    }
  }

  async function handleDeleteEvent(eventId: string) {
    await authFetch(`/api/events?id=${encodeURIComponent(eventId)}`, {
      method: "DELETE",
    });
    await loadEvents();
  }

  function copyLink(key: string, url: string) {
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2200);
  }

  const otherCoaches = allCoaches.filter((c) => c.id !== activeCoach.id);
  const todayIso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const isEventPast = (evt: PopUpEvent) => {
    const dates = getPopUpEventDates(evt);
    const lastDate = dates[dates.length - 1] || evt.date;
    return lastDate < todayIso;
  };
  const upcomingEvents = events
    .filter((e) => !isEventPast(e))
    .sort((a, b) => a.date.localeCompare(b.date));
  const pastEvents = events
    .filter((e) => isEventPast(e))
    .sort((a, b) => b.date.localeCompare(a.date));
  const visibleEvents =
    clinicFilter === "upcoming" ? upcomingEvents : pastEvents;

  return (
    <div className="space-y-5">
      {/* Top Action Bar: Upcoming/Past Clinics + "+ New clinic" Drawer Toggle */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-brand-600 shrink-0" />
              {clinicFilter === "upcoming"
                ? `Upcoming clinics (${upcomingEvents.length})`
                : `Past clinics (${pastEvents.length})`}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-all active:scale-[0.98] shrink-0 ${
              showCreateForm
                ? "bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200"
                : "bg-brand-600 hover:bg-brand-700 text-white"
            }`}
          >
            {showCreateForm ? (
              <>
                <X className="w-4 h-4" />
                Close
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                New clinic
              </>
            )}
          </button>
        </div>

        {events.length > 0 && (
          <div
            role="tablist"
            aria-label="Filter pop-up clinics"
            className="inline-flex bg-slate-200/75 p-1 rounded-xl gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={clinicFilter === "upcoming"}
              onClick={() => setClinicFilter("upcoming")}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                clinicFilter === "upcoming"
                  ? "bg-white text-brand-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Upcoming ({upcomingEvents.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={clinicFilter === "past"}
              onClick={() => setClinicFilter("past")}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                clinicFilter === "past"
                  ? "bg-white text-brand-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Past ({pastEvents.length})
            </button>
          </div>
        )}
      </div>

      {formMsg && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2.5 shadow-sm">
          <p className="text-xs sm:text-sm font-bold text-emerald-900">
            ✓ {formMsg}
          </p>
          {createdEventSlug && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const origin =
                    typeof window !== "undefined"
                      ? window.location.origin
                      : "https://www.cheersphere.net";
                  copyLink(
                    "just_created",
                    `${origin}/events/${createdEventSlug}`
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
              >
                {copiedKey === "just_created" ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Copied link!
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy booking link
                  </>
                )}
              </button>
              <Link
                href={`/events/${createdEventSlug}`}
                target="_blank"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-emerald-200 text-emerald-800 text-xs font-semibold hover:bg-emerald-100/60"
              >
                Preview clinic
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-5">
        {/* ACTIVE POP-UP CLINICS LIST (First by default; moves below drawer when "+ New clinic" is open) */}
        <div ref={eventsListRef} className="order-2 space-y-4 scroll-mt-20">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
            {loading ? (
              <div
                className="divide-y divide-slate-100"
                role="status"
                aria-label="Loading your pop-up clinics"
              >
                {Array.from({ length: 2 }).map((_, idx) => (
                  <div key={idx} className="p-5 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <div className="h-5 w-24 rounded-full bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
                        <div className="h-5 w-56 max-w-full rounded-lg bg-slate-200/80 animate-pulse motion-reduce:animate-none" />
                      </div>
                      <div className="h-6 w-20 rounded-full bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="h-3.5 w-28 rounded-md bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
                      <div className="h-3.5 w-32 rounded-md bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
                      <div className="h-3.5 w-40 rounded-md bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <div className="h-9 w-28 rounded-xl bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
                      <div className="h-9 w-24 rounded-xl bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
                      <div className="h-9 w-24 rounded-xl bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
                    </div>
                  </div>
                ))}
                <span className="sr-only">Loading your pop-up clinics...</span>
              </div>
            ) : visibleEvents.length === 0 ? (
              <div className="px-5 py-8 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-800">
                  {clinicFilter === "upcoming"
                    ? "No upcoming pop-up clinics yet"
                    : "No past pop-up clinics yet"}
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {clinicFilter === "upcoming"
                    ? "Host a travel trip, multi-coach clinic, or small-group session with its own shareable booking link."
                    : "Completed clinics and their attendee rosters will appear here."}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {clinicFilter === "upcoming" && !showCreateForm && (
                    <button
                      type="button"
                      onClick={() => setShowCreateForm(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm"
                    >
                      <Plus className="w-4 h-4" />
                      New clinic
                    </button>
                  )}
                  {clinicFilter === "upcoming" && pastEvents.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setClinicFilter("past")}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold"
                    >
                      View past clinics ({pastEvents.length})
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {visibleEvents.map((evt) => {
                  const isPastClinic = isEventPast(evt);
                  const isHost =
                    isAdmin || evt.hostCoachId === activeCoach.id;
                  const mySlot = evt.coaches.find(
                    (c) => c.coachId === activeCoach.id
                  );
                  const isEditingMe = !isPastClinic && editingEventId === evt.id;
                  const origin =
                    typeof window !== "undefined"
                      ? window.location.origin
                      : "https://www.cheersphere.net";
                  const publicUrl = `${origin}/events/${evt.slug}`;
                  const inviteUrl = `${origin}/events/${evt.slug}?invite=${evt.inviteCode}`;
                  const unaddedCoaches = allCoaches.filter(
                    (c) => !evt.coaches.some((s) => s.coachId === c.id)
                  );

                  const evtDates = getPopUpEventDates(evt);
                  const blocksHomeHours = evt.overrideWeeklyAvailability !== false;
                  const primarySlot =
                    mySlot ||
                    evt.coaches.find((c) => c.coachId === evt.hostCoachId) ||
                    evt.coaches[0];
                  const primaryWindows = primarySlot
                    ? getPopUpCoachWindowsForDate(primarySlot, evt.date)
                    : [];
                  const scheduleRows = getScheduleWithBreaks(primaryWindows);
                  const clinicConflicts = !isPastClinic
                    ? findOverlappingBusyBlocks(
                        calendarBusyBlocks,
                        evtDates.map((d) => ({
                          date: d,
                          windows: primarySlot
                            ? getPopUpCoachWindowsForDate(primarySlot, d)
                            : [],
                        }))
                      )
                    : [];
                  const activeCount = (rosterByEvent[evt.id] || []).filter(
                    (b) => b.status !== "cancelled"
                  ).length;

                  return (
                    <div
                      key={evt.id}
                      className={`p-4 sm:p-6 space-y-3.5 ${
                        isPastClinic ? "bg-slate-50/75" : ""
                      }`}
                    >
                      {/* Top Meta Row: Date + Format + Role */}
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              isPastClinic
                                ? "bg-slate-200/80 text-slate-700"
                                : "bg-brand-50 text-brand-700"
                            }`}
                          >
                            <Calendar className="w-3 h-3" />
                            {evtDates.length > 1
                              ? `${formatShortDate(evtDates[0])} – ${formatShortDate(
                                  evtDates[evtDates.length - 1]
                                )} (${evtDates.length} days)`
                              : formatShortDate(evt.date)}
                          </span>
                          {isPastClinic && (
                            <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold uppercase">
                              Completed
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                            {evt.format === "general_admission"
                              ? `General Admission · ${
                                  evt.maxAthletesPerSlot || 30
                                } spots${
                                  evt.priceCents
                                    ? ` · ${formatPrice(evt.priceCents)}`
                                    : ""
                                }`
                              : evt.format === "small_group_slots"
                              ? `Small-Group · ${
                                  evt.maxAthletesPerSlot || 4
                                }/slot (${
                                  evt.slotDurationMinutes || 60
                                }m)${
                                  evt.priceCents
                                    ? ` · ${formatPrice(evt.priceCents)}`
                                    : ""
                                }`
                              : "1-on-1 Lesson Slots"}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold uppercase">
                            {isHost ? "Host" : "Co-Coach"}
                          </span>
                        </div>

                        <h3 className="font-display font-bold text-lg text-slate-900 leading-snug">
                          {evt.title}
                        </h3>
                        <p className="text-xs text-slate-600 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-brand-500 shrink-0" />
                          <span>
                            {evt.locationName} · {evt.locationAddress}
                          </span>
                        </p>

                        {/* Unified Availability Note */}
                        {!isPastClinic && blocksHomeHours && (
                          <p className="text-[11px] text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded-lg px-2.5 py-1.5 font-medium">
                            Weekly hours stay saved. Regular bookings are
                            blocked on this date.
                          </p>
                        )}

                        {/* Personal Calendar Conflict Warning */}
                        {!isPastClinic && clinicConflicts.length > 0 && (
                          <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-950 space-y-1">
                            <p className="font-bold flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              Personal calendar conflict
                              {clinicConflicts.length > 1 ? "s" : ""} detected
                            </p>
                            <ul className="space-y-0.5 pl-5 list-disc">
                              {clinicConflicts.slice(0, 3).map((c, cIdx) => (
                                <li key={`${c.date}-${c.startMin}-${cIdx}`}>
                                  <span className="font-semibold">
                                    {c.summary}
                                  </span>{" "}
                                  ({formatShortDate(c.date)} ·{" "}
                                  {c.allDay
                                    ? "All day"
                                    : `${formatMinutes12h(
                                        c.startMin
                                      )}–${formatMinutes12h(c.endMin)}`}
                                  )
                                </li>
                              ))}
                              {clinicConflicts.length > 3 && (
                                <li className="text-amber-800">
                                  +{clinicConflicts.length - 3} more conflict
                                  {clinicConflicts.length - 3 === 1 ? "" : "s"}
                                </li>
                              )}
                            </ul>
                            <p className="text-amber-800">
                              {evt.respectExternalCalendar
                                ? "Calendar blocking is ON — overlapping slots are currently hidden."
                                : "Clinic stays bookable — personal calendar events do not block this clinic unless you turn it on in Settings."}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Scannable Time Blocks & Auto-Computed Break */}
                      {scheduleRows.length > 0 && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1.5">
                          {scheduleRows.map((row, rIdx) =>
                            row.kind === "break" ? (
                              <div
                                key={`brk_${rIdx}`}
                                className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 border border-amber-200/80 px-2.5 py-1.5 text-xs"
                              >
                                <span className="font-bold text-amber-800">
                                  Break
                                </span>
                                <span className="font-semibold text-amber-900 tabular-nums">
                                  {formatTime12h(row.startTime)} –{" "}
                                  {formatTime12h(row.endTime)}
                                </span>
                              </div>
                            ) : (
                              <div
                                key={`blk_${rIdx}`}
                                className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200/70 px-2.5 py-1.5 text-xs"
                              >
                                <span className="font-semibold text-slate-600 inline-flex items-center gap-1.5">
                                  <Clock className="w-3.5 h-3.5 text-brand-500 shrink-0" />
                                  {primaryWindows.length > 1
                                    ? `Block ${row.index}`
                                    : "Clinic hours"}
                                </span>
                                <span className="font-bold text-slate-900 tabular-nums">
                                  {formatTime12h(row.startTime)} –{" "}
                                  {formatTime12h(row.endTime)}
                                </span>
                              </div>
                            )
                          )}
                        </div>
                      )}

                      {/* Primary Full-Width Roster CTA + Per-Coach Breakdown */}
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenRosterEventIds((prev) => ({
                              ...prev,
                              [evt.id]: !prev[evt.id],
                            }));
                            if (!rosterByEvent[evt.id]) {
                              loadRosterForEvent(evt.id);
                            }
                          }}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-all active:scale-[0.99]"
                        >
                          <Users className="w-4 h-4 shrink-0" />
                          <span>
                            View clinic roster · {activeCount}{" "}
                            {activeCount === 1 ? "booking" : "bookings"}
                          </span>
                          {openRosterEventIds[evt.id] ? (
                            <ChevronUp className="w-4 h-4 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 shrink-0" />
                          )}
                        </button>

                        {/* Compact Clickable Per-Coach Summary Breakdown */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 px-1">
                          {evt.coaches.map((slot, cIdx) => {
                            const cObj = allCoaches.find(
                              (c) => c.id === slot.coachId
                            );
                            const fullName = cObj?.name || slot.coachId;
                            const firstName = fullName.split(" ")[0];
                            const coachBookedCount = (
                              rosterByEvent[evt.id] || []
                            ).filter(
                              (b) =>
                                b.coachId === slot.coachId &&
                                b.status !== "cancelled"
                            ).length;
                            return (
                              <span
                                key={slot.coachId}
                                className="inline-flex items-center gap-2"
                              >
                                {cIdx > 0 && (
                                  <span className="text-slate-300">·</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRosterCoachFilter((prev) => ({
                                      ...prev,
                                      [evt.id]: slot.coachId,
                                    }));
                                    setOpenRosterEventIds((prev) => ({
                                      ...prev,
                                      [evt.id]: true,
                                    }));
                                  }}
                                  title={`View ${fullName}'s bookings`}
                                  className="hover:text-brand-700 font-semibold transition-colors"
                                >
                                  {firstName}:{" "}
                                  <span className="font-bold text-slate-900">
                                    {coachBookedCount}
                                  </span>
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {/* Primary Share & Preview Actions (upcoming clinics only) */}
                      {!isPastClinic && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => copyLink(`pub_${evt.id}`, publicUrl)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-brand-50 hover:bg-brand-100 border border-brand-200 text-brand-800 text-xs font-bold transition-colors"
                        >
                          {copiedKey === `pub_${evt.id}` ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              Copied link!
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy booking link
                            </>
                          )}
                        </button>
                        <Link
                          href={`/events/${evt.slug}`}
                          target="_blank"
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors"
                        >
                          Preview clinic
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                      )}

                      {/* Clear Edit Scope Buttons: My hours & lessons (just me) vs Settings (all coaches) */}
                      {!isPastClinic && (mySlot || isHost) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {mySlot && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingMe) {
                                  setEditingEventId(null);
                                  return;
                                }
                                setEditingFullEventId(null);
                                setEditingEventId(evt.id);
                                setMyBlocks(
                                  getPopUpCoachWindowsForDate(mySlot, evt.date)
                                );
                                setMySlotInterval(
                                  mySlot.slotIntervalMinutes === 60
                                    ? -1
                                    : mySlot.slotIntervalMinutes || 0
                                );
                                setMyCustomOffers(mySlot.customOffers || []);
                                setNewOfferTitle("");
                                setNewOfferDuration("30");
                                setNewOfferPrice("40");
                                const initWindows: Record<
                                  string,
                                  { startTime: string; endTime: string }
                                > = {};
                                for (const d of evtDates) {
                                  initWindows[d] = getPopUpCoachWindowForDate(
                                    mySlot,
                                    d
                                  );
                                }
                                setMyDayWindows(initWindows);
                              }}
                              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-colors ${
                                isEditingMe
                                  ? "bg-brand-50 border-brand-400 text-brand-900"
                                  : "bg-white hover:bg-slate-50 border-slate-200 text-slate-800"
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                                <Pencil className="w-3.5 h-3.5 text-brand-600 shrink-0" />
                                My hours &amp; lessons
                              </span>
                              <span className="text-[10px] font-semibold text-slate-500 shrink-0">
                                just me
                              </span>
                            </button>
                          )}

                          {isHost && (
                            <button
                              type="button"
                              onClick={() => {
                                if (editingFullEventId === evt.id) {
                                  setEditingFullEventId(null);
                                  return;
                                }
                                setEditingEventId(null);
                                setEditingFullEventId(evt.id);
                                setEditEvtTitle(evt.title);
                                setEditEvtDate(evt.date);
                                setEditEvtDesc(evt.description || "");
                                setEditEvtWaiverUrl(evt.waiverUrl || "");
                                const hostSlot =
                                  evt.coaches.find(
                                    (c) => c.coachId === evt.hostCoachId
                                  ) || evt.coaches[0];
                                setEditEvtBlocks(
                                  hostSlot
                                    ? getPopUpCoachWindowsForDate(
                                        hostSlot,
                                        evt.date
                                      )
                                    : [{ startTime: "12:30", endTime: "15:30" }]
                                );
                                setApplyBlocksToAll(true);
                              }}
                              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-colors ${
                                editingFullEventId === evt.id
                                  ? "bg-brand-50 border-brand-400 text-brand-900"
                                  : "bg-white hover:bg-slate-50 border-slate-200 text-slate-800"
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                                <Settings2 className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                Settings
                              </span>
                              <span className="text-[10px] font-semibold text-slate-500 shrink-0">
                                all coaches
                              </span>
                            </button>
                          )}
                        </div>
                      )}

                      {/* Full In-Place Clinic Editor (keeps the exact same parent booking link!) */}
                      {!isPastClinic && isHost && editingFullEventId === evt.id && (
                        <div className="rounded-2xl bg-brand-50/70 border border-brand-200 p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-brand-950">
                              Edit Clinic Details &amp; Schedule (Parent link stays the same!)
                            </p>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Clinic Name
                              </label>
                              <input
                                type="text"
                                value={editEvtTitle}
                                onChange={(e) => setEditEvtTitle(e.target.value)}
                                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Date
                              </label>
                              <input
                                type="date"
                                value={editEvtDate}
                                onChange={(e) => setEditEvtDate(e.target.value)}
                                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Details / Notes for Parents
                            </label>
                            <textarea
                              rows={2}
                              value={editEvtDesc}
                              onChange={(e) => setEditEvtDesc(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Gym Waiver Link (Optional)
                            </label>
                            <input
                              type="url"
                              value={editEvtWaiverUrl}
                              onChange={(e) =>
                                setEditEvtWaiverUrl(e.target.value)
                              }
                              placeholder="https://..."
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                            />
                          </div>

                          {/* Edit Split Time Blocks / Middle Break for ALL Coaches at Once */}
                          <div className="space-y-2 pt-1 border-t border-brand-200/70">
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={applyBlocksToAll}
                                onChange={(e) =>
                                  setApplyBlocksToAll(e.target.checked)
                                }
                                className="rounded border-brand-400 text-brand-600"
                              />
                              Update Time Blocks / Break for ALL Coaches on This Clinic
                            </label>
                            {applyBlocksToAll && (
                              <div className="space-y-2">
                                {editEvtBlocks.map((blk, bIdx) => (
                                  <div
                                    key={bIdx}
                                    className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-2"
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="text-[11px] font-bold text-slate-600">
                                        Session Block {bIdx + 1}
                                      </span>
                                      {editEvtBlocks.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEditEvtBlocks((prev) =>
                                              prev.filter((_, i) => i !== bIdx)
                                            )
                                          }
                                          className="text-[11px] font-bold text-red-600 hover:underline"
                                        >
                                          Remove
                                        </button>
                                      )}
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <div className="min-w-0 overflow-hidden">
                                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                          Start Time
                                        </label>
                                        <input
                                          type="time"
                                          step={60}
                                          value={blk.startTime}
                                          onChange={(e) =>
                                            setEditEvtBlocks((prev) =>
                                              prev.map((item, i) =>
                                                i === bIdx
                                                  ? {
                                                      ...item,
                                                      startTime: e.target.value,
                                                    }
                                                  : item
                                              )
                                            )
                                          }
                                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                                        />
                                      </div>
                                      <div className="min-w-0 overflow-hidden">
                                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                          End Time
                                        </label>
                                        <input
                                          type="time"
                                          step={60}
                                          value={blk.endTime}
                                          onChange={(e) =>
                                            setEditEvtBlocks((prev) =>
                                              prev.map((item, i) =>
                                                i === bIdx
                                                  ? {
                                                      ...item,
                                                      endTime: e.target.value,
                                                    }
                                                  : item
                                              )
                                            )
                                          }
                                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                ))}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditEvtBlocks((prev) => [
                                      ...prev,
                                      { startTime: "17:00", endTime: "20:00" },
                                    ])
                                  }
                                  className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  Add time block
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              disabled={savingFullEvent}
                              onClick={() => handleSaveFullEvent(evt.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-sm"
                            >
                              <Save className="w-3.5 h-3.5" />
                              {savingFullEvent
                                ? "Saving Changes..."
                                : "Save Clinic Changes"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingFullEventId(null)}
                              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Participating Coaches, Roster & Inline Editors */}
                      {(openRosterEventIds[evt.id] ||
                        isEditingMe ||
                        (!isPastClinic && editingFullEventId === evt.id)) && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5">
                          {evt.coaches.length > 1 && openRosterEventIds[evt.id] && (
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                Participating Coaches ({evt.coaches.length})
                              </p>
                              {evt.coaches.map((slot) => {
                                const cObj = allCoaches.find(
                                  (c) => c.id === slot.coachId
                                );
                                const isMe = slot.coachId === activeCoach.id;
                                const coachBookedCount = (
                                  rosterByEvent[evt.id] || []
                                ).filter(
                                  (b) =>
                                    b.coachId === slot.coachId &&
                                    b.status !== "cancelled"
                                ).length;
                                return (
                                  <div
                                    key={slot.coachId}
                                    className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white rounded-lg px-3 py-2 border border-slate-200/70"
                                  >
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-bold text-slate-900">
                                        {cObj?.name || slot.coachId}
                                        {isMe && (
                                          <span className="ml-1.5 text-[10px] font-bold text-brand-700 bg-brand-50 px-1.5 py-0.5 rounded">
                                            You
                                          </span>
                                        )}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRosterCoachFilter((prev) => ({
                                            ...prev,
                                            [evt.id]: slot.coachId,
                                          }));
                                          setOpenRosterEventIds((prev) => ({
                                            ...prev,
                                            [evt.id]: true,
                                          }));
                                        }}
                                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors ${
                                          coachBookedCount > 0
                                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                            : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
                                        }`}
                                        title="View scheduled athletes for this coach"
                                      >
                                        {coachBookedCount} booked
                                      </button>
                                    </div>
                                    <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                                      <Clock className="w-3.5 h-3.5 text-brand-500 shrink-0" />
                                      {getPopUpCoachWindowsForDate(
                                        slot,
                                        evt.date
                                      )
                                        .map(
                                          (w) =>
                                            `${formatTime12h(
                                              w.startTime
                                            )} – ${formatTime12h(w.endTime)}`
                                        )
                                        .join(" & ")}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                        {/* Expandable Clinic Roster — see everyone scheduled across all coaches */}
                        {openRosterEventIds[evt.id] && (() => {
                          const allEventBookings = rosterByEvent[evt.id] || [];
                          const activeFilter =
                            rosterCoachFilter[evt.id] || "all";
                          const visibleBookings =
                            activeFilter === "all"
                              ? allEventBookings
                              : allEventBookings.filter(
                                  (b) => b.coachId === activeFilter
                                );
                          const activeVisibleCount = visibleBookings.filter(
                            (b) => b.status !== "cancelled"
                          ).length;
                          const isMultiDay = evtDates.length > 1;
                          return (
                            <div className="mt-2.5 rounded-xl bg-white border border-brand-200/90 p-3 space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                                  <Users className="w-3.5 h-3.5 text-brand-600" />
                                  Clinic Roster ({activeVisibleCount})
                                </p>
                                <button
                                  type="button"
                                  onClick={() => loadRosterForEvent(evt.id)}
                                  disabled={Boolean(rosterLoadingByEvent[evt.id])}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline disabled:opacity-50"
                                >
                                  <RefreshCw
                                    className={`w-3 h-3 ${
                                      rosterLoadingByEvent[evt.id]
                                        ? "animate-spin"
                                        : ""
                                    }`}
                                  />
                                  Refresh
                                </button>
                              </div>

                              {/* Coach Filter Pills */}
                              {evt.coaches.length > 1 && (
                                <div className="flex flex-wrap gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRosterCoachFilter((prev) => ({
                                        ...prev,
                                        [evt.id]: "all",
                                      }))
                                    }
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                                      activeFilter === "all"
                                        ? "bg-brand-600 text-white border-brand-600"
                                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                                    }`}
                                  >
                                    All Coaches (
                                    {
                                      allEventBookings.filter(
                                        (b) => b.status !== "cancelled"
                                      ).length
                                    }
                                    )
                                  </button>
                                  {evt.coaches.map((slot) => {
                                    const cObj = allCoaches.find(
                                      (c) => c.id === slot.coachId
                                    );
                                    const firstName =
                                      (cObj?.name || slot.coachId).split(" ")[0];
                                    const cnt = allEventBookings.filter(
                                      (b) =>
                                        b.coachId === slot.coachId &&
                                        b.status !== "cancelled"
                                    ).length;
                                    return (
                                      <button
                                        key={slot.coachId}
                                        type="button"
                                        onClick={() =>
                                          setRosterCoachFilter((prev) => ({
                                            ...prev,
                                            [evt.id]: slot.coachId,
                                          }))
                                        }
                                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                                          activeFilter === slot.coachId
                                            ? "bg-brand-600 text-white border-brand-600"
                                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                                        }`}
                                      >
                                        {firstName} ({cnt})
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {rosterLoadingByEvent[evt.id] &&
                              allEventBookings.length === 0 ? (
                                <div
                                  className="space-y-2 py-2"
                                  role="status"
                                  aria-label="Loading scheduled athletes"
                                >
                                  {Array.from({ length: 3 }).map((_, idx) => (
                                    <div
                                      key={idx}
                                      className="rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 flex items-center justify-between gap-3"
                                    >
                                      <div className="space-y-1.5 flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                          <div className="h-3.5 w-20 rounded-md bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
                                          <div className="h-4 w-32 rounded-md bg-slate-200/80 animate-pulse motion-reduce:animate-none" />
                                        </div>
                                        <div className="h-3 w-44 max-w-full rounded-md bg-slate-100 animate-pulse motion-reduce:animate-none" />
                                      </div>
                                      <div className="h-6 w-20 rounded-full bg-slate-200/70 animate-pulse motion-reduce:animate-none shrink-0" />
                                    </div>
                                  ))}
                                  <span className="sr-only">
                                    Loading scheduled athletes...
                                  </span>
                                </div>
                              ) : visibleBookings.length === 0 ? (
                                <p className="text-xs text-slate-500 py-2">
                                  No athletes scheduled yet
                                  {activeFilter !== "all"
                                    ? " for this coach"
                                    : ""}
                                  . Share the Parent Booking Link below to fill
                                  spots!
                                </p>
                              ) : (
                                (() => {
                                  const rosterSlot =
                                    activeFilter !== "all"
                                      ? evt.coaches.find(
                                          (c) => c.coachId === activeFilter
                                        ) || primarySlot
                                      : primarySlot;
                                  const sortedRoster = [...visibleBookings].sort(
                                    (a, b) => {
                                      const d = a.date.localeCompare(b.date);
                                      return d !== 0
                                        ? d
                                        : a.startTime.localeCompare(b.startTime);
                                    }
                                  );

                                  return (
                                    <div className="divide-y divide-slate-100 border border-slate-100 rounded-lg overflow-hidden">
                                      {sortedRoster.map((b, bIdx) => {
                                        const isCancelled =
                                          b.status === "cancelled";
                                        const coachFirst =
                                          b.coachName.split(" ")[0];
                                        const prev =
                                          bIdx > 0
                                            ? sortedRoster[bIdx - 1]
                                            : null;

                                        // Check for any scheduled break (from split time blocks) sitting between prev and b
                                        let breakBanner: {
                                          startTime: string;
                                          endTime: string;
                                        } | null = null;
                                        if (
                                          prev &&
                                          prev.date === b.date &&
                                          prev.endTime < b.startTime
                                        ) {
                                          const dayBreaks = rosterSlot
                                            ? getScheduleWithBreaks(
                                                getPopUpCoachWindowsForDate(
                                                  rosterSlot,
                                                  b.date
                                                )
                                              ).filter(
                                                (
                                                  r
                                                ): r is {
                                                  kind: "break";
                                                  startTime: string;
                                                  endTime: string;
                                                } => r.kind === "break"
                                              )
                                            : [];
                                          const matchingBreak = dayBreaks.find(
                                            (br) =>
                                              br.startTime >= prev.endTime &&
                                              br.endTime <= b.startTime
                                          );
                                          if (matchingBreak) {
                                            breakBanner = {
                                              startTime:
                                                matchingBreak.startTime,
                                              endTime: matchingBreak.endTime,
                                            };
                                          }
                                        }

                                        return (
                                          <div key={b.id}>
                                            {breakBanner && (
                                              <div className="px-2.5 py-1.5 bg-amber-50/90 border-b border-amber-200/80 flex items-center justify-between gap-2 text-[11px]">
                                                <span className="font-bold text-amber-800 inline-flex items-center gap-1">
                                                  <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                                                  Break
                                                </span>
                                                <span className="font-bold text-amber-900 tabular-nums">
                                                  {formatTime12h(
                                                    breakBanner.startTime
                                                  )}{" "}
                                                  –{" "}
                                                  {formatTime12h(
                                                    breakBanner.endTime
                                                  )}
                                                </span>
                                              </div>
                                            )}

                                            <div
                                              className={`px-2.5 py-1.5 text-xs space-y-0.5 ${
                                                isCancelled
                                                  ? "bg-slate-50/80 opacity-60"
                                                  : "bg-white"
                                              }`}
                                            >
                                              {/* Line 1: Time + Athlete Name | Price + Pay Status */}
                                              <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5 min-w-0 truncate">
                                                  <span className="font-bold text-brand-700 shrink-0 tabular-nums">
                                                    {isMultiDay
                                                      ? `${formatShortDate(b.date)} · `
                                                      : ""}
                                                    {formatTime12h(b.startTime)}
                                                    –{formatTime12h(b.endTime)}
                                                  </span>
                                                  <span
                                                    className={`font-bold text-slate-900 truncate ${
                                                      isCancelled
                                                        ? "line-through"
                                                        : ""
                                                    }`}
                                                  >
                                                    {b.athleteName}
                                                  </span>
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0">
                                                  <span className="font-bold text-slate-900 tabular-nums">
                                                    {formatPrice(b.priceCents)}
                                                  </span>
                                                  {isCancelled ? (
                                                    <span className="px-1.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-[9px] font-bold">
                                                      Cancelled
                                                    </span>
                                                  ) : b.paidDirectly ? (
                                                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-bold">
                                                      Paid
                                                    </span>
                                                  ) : (
                                                    <span className="px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-bold">
                                                      At Lesson
                                                    </span>
                                                  )}
                                                </div>
                                              </div>

                                              {/* Line 2: Coach + Age/Level + Lesson all on one line */}
                                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-600 leading-tight">
                                                <span className="px-1.5 py-0.5 rounded bg-brand-50 text-brand-800 font-semibold text-[10px]">
                                                  Coach {coachFirst}
                                                </span>
                                                <span className="text-slate-500">
                                                  Age {b.athleteAge} ·{" "}
                                                  {b.athleteLevel}
                                                </span>
                                                <span className="text-slate-300">
                                                  ·
                                                </span>
                                                <span className="text-slate-700 font-medium">
                                                  {b.serviceTitle} (
                                                  {b.durationMinutes}m)
                                                </span>
                                              </div>

                                              {/* Line 3: Compact contact row (Host/Admin only) */}
                                              {b.contactEmail && (
                                                <p className="text-[10.5px] text-slate-500 truncate leading-tight">
                                                  {b.contactEmail}
                                                  {b.contactPhone
                                                    ? ` · ${b.contactPhone}`
                                                    : ""}
                                                </p>
                                              )}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  );
                                })()
                              )}
                            </div>
                          );
                        })()}

                        {/* Inline Edit My Hours (triggered from "My hours & lessons · just me" button above) */}
                        {isEditingMe && (
                          <div className="mt-2 pt-2 border-t border-slate-200 space-y-2.5">
                            {evtDates.length <= 1 ? (
                              <div className="space-y-2.5">
                                {myBlocks.map((blk, bIdx) => (
                                  <div
                                    key={bIdx}
                                    className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-2"
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="text-[11px] font-bold text-slate-600">
                                        Session Block {bIdx + 1}
                                      </span>
                                      {myBlocks.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setMyBlocks((prev) =>
                                              prev.filter((_, idx) => idx !== bIdx)
                                            )
                                          }
                                          className="text-[11px] font-bold text-red-600 hover:underline"
                                        >
                                          Remove
                                        </button>
                                      )}
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <div>
                                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                          Start
                                        </label>
                                        <input
                                          type="time"
                                          step={60}
                                          value={blk.startTime}
                                          onChange={(e) =>
                                            setMyBlocks((prev) =>
                                              prev.map((item, idx) =>
                                                idx === bIdx
                                                  ? {
                                                      ...item,
                                                      startTime: e.target.value,
                                                    }
                                                  : item
                                              )
                                            )
                                          }
                                          className="w-full max-w-full box-border px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                          End
                                        </label>
                                        <input
                                          type="time"
                                          step={60}
                                          value={blk.endTime}
                                          onChange={(e) =>
                                            setMyBlocks((prev) =>
                                              prev.map((item, idx) =>
                                                idx === bIdx
                                                  ? {
                                                      ...item,
                                                      endTime: e.target.value,
                                                    }
                                                  : item
                                              )
                                            )
                                          }
                                          className="w-full max-w-full box-border px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                ))}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMyBlocks((prev) => [
                                      ...prev,
                                      { startTime: "17:00", endTime: "20:00" },
                                    ])
                                  }
                                  className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  Add time block
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {evtDates.map((d) => {
                                  const w = myDayWindows[d] || {
                                    startTime: myBlocks[0]?.startTime || "10:00",
                                    endTime: myBlocks[0]?.endTime || "16:00",
                                  };
                                  return (
                                    <div
                                      key={d}
                                      className="grid grid-cols-3 gap-2 items-center bg-white rounded-lg p-2 border border-slate-200/80"
                                    >
                                      <span className="text-[11px] font-bold text-slate-700">
                                        {formatShortDate(d)}
                                      </span>
                                      <input
                                        type="time"
                                        step={60}
                                        value={w.startTime}
                                        onChange={(e) =>
                                          setMyDayWindows((prev) => ({
                                            ...prev,
                                            [d]: {
                                              ...w,
                                              startTime: e.target.value,
                                            },
                                          }))
                                        }
                                        className="min-w-0 px-2 py-1 rounded-md border border-slate-200 text-xs"
                                      />
                                      <input
                                        type="time"
                                        step={60}
                                        value={w.endTime}
                                        onChange={(e) =>
                                          setMyDayWindows((prev) => ({
                                            ...prev,
                                            [d]: {
                                              ...w,
                                              endTime: e.target.value,
                                            },
                                          }))
                                        }
                                        className="min-w-0 px-2 py-1 rounded-md border border-slate-200 text-xs"
                                      />
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                            {/* Per-Coach Slot Spacing & Clinic-Only Lesson Offers (e.g., 30-min $40 Flyer Stretch) */}
                            {(evt.format || "private_slots") ===
                              "private_slots" && (
                              <div className="space-y-2.5 pt-2 border-t border-slate-200/80">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-slate-700">
                                    My Time Slot Spacing
                                  </span>
                                  <div className="inline-flex rounded-lg bg-white border border-slate-200 p-0.5 text-[11px] font-bold">
                                    {[
                                      { val: 0, label: "Default" },
                                      { val: -1, label: "Match" },
                                      { val: 45, label: "45m" },
                                      { val: 30, label: "30m" },
                                    ].map((opt) => (
                                      <button
                                        key={opt.val}
                                        type="button"
                                        onClick={() => setMySlotInterval(opt.val)}
                                        className={`px-2 py-1 rounded-md transition-colors ${
                                          mySlotInterval === opt.val
                                            ? "bg-brand-600 text-white"
                                            : "text-slate-600 hover:bg-slate-100"
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-2">
                                  <p className="text-[11px] font-bold text-slate-700">
                                    My Clinic-Only Lessons (Optional, e.g., 30m $40 Flyer Stretch)
                                  </p>
                                  {myCustomOffers.length > 0 && (
                                    <div className="space-y-1">
                                      {myCustomOffers.map((offer) => (
                                        <div
                                          key={offer.id}
                                          className="flex items-center justify-between gap-2 text-xs bg-brand-50/70 border border-brand-200/70 rounded-lg px-2.5 py-1.5"
                                        >
                                          <span className="font-semibold text-brand-900">
                                            {offer.title} · {offer.durationMinutes}m ·{" "}
                                            {formatPrice(offer.priceCents)}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setMyCustomOffers((prev) =>
                                                prev.filter((o) => o.id !== offer.id)
                                              )
                                            }
                                            className="text-red-600 font-bold text-[11px] hover:underline"
                                          >
                                            Remove
                                          </button>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  <div className="grid grid-cols-1 sm:grid-cols-6 gap-1.5">
                                    <input
                                      type="text"
                                      placeholder="Lesson (e.g., Flyer Stretch)"
                                      value={newOfferTitle}
                                      onChange={(e) => setNewOfferTitle(e.target.value)}
                                      className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                                    />
                                    <select
                                      value={newOfferDuration}
                                      onChange={(e) => setNewOfferDuration(e.target.value)}
                                      className="sm:col-span-1 px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                                    >
                                      <option value="30">30 min</option>
                                      <option value="45">45 min</option>
                                      <option value="60">60 min</option>
                                    </select>
                                    <input
                                      type="number"
                                      min={5}
                                      placeholder="$40"
                                      value={newOfferPrice}
                                      onChange={(e) => setNewOfferPrice(e.target.value)}
                                      className="sm:col-span-1 px-2 py-1.5 rounded-lg border border-slate-200 text-xs"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const cleanTitle = newOfferTitle.trim();
                                        const priceNum = Number(newOfferPrice);
                                        const durNum = Number(newOfferDuration) || 30;
                                        if (!cleanTitle || !priceNum || priceNum < 5) return;
                                        setMyCustomOffers((prev) => [
                                          ...prev,
                                          {
                                            id: `popup_offer_${Date.now().toString(36)}`,
                                            title: cleanTitle,
                                            durationMinutes: durNum,
                                            priceCents: Math.round(priceNum * 100),
                                          },
                                        ]);
                                        setNewOfferTitle("");
                                      }}
                                      className="sm:col-span-1 px-2.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
                                    >
                                      + Add
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={savingSlot}
                                onClick={() => handleSaveMyHours(evt)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
                              >
                                <Save className="w-3.5 h-3.5" />
                                {savingSlot ? "Saving..." : "Save My Hours"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingEventId(null)}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Host: Slot Spacing toggle (inside Settings · all coaches) */}
                        {isHost &&
                          editingFullEventId === evt.id &&
                          (evt.format || "private_slots") !==
                            "general_admission" && (
                            <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                Time Slot Spacing
                              </span>
                              <div className="inline-flex rounded-lg bg-white border border-slate-200 p-0.5 text-[11px] font-bold">
                                {(() => {
                                  const activeInterval =
                                    evt.slotIntervalMinutes === 30 ||
                                    evt.slotIntervalMinutes === 45
                                      ? evt.slotIntervalMinutes
                                      : -1;
                                  return [
                                    { val: -1, label: "Match lesson" },
                                    { val: 45, label: "Every 45m" },
                                    { val: 30, label: "Every 30m" },
                                  ].map((opt) => {
                                    const active = activeInterval === opt.val;
                                    return (
                                      <button
                                        key={opt.val}
                                        type="button"
                                        onClick={() =>
                                          handleUpdateSlotInterval(evt, opt.val)
                                        }
                                        className={`px-2 py-1 rounded-md transition-colors ${
                                          active
                                            ? "bg-brand-600 text-white"
                                            : "text-slate-600 hover:bg-slate-100"
                                        }`}
                                      >
                                        {opt.label}
                                      </button>
                                    );
                                  });
                                })()}
                              </div>
                            </div>
                          )}

                        {/* Host: Personal Calendar Blocking toggle (inside Settings) */}
                        {isHost && editingFullEventId === evt.id && (
                          <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Personal Calendar Blocking
                            </span>
                            <div className="inline-flex rounded-lg bg-white border border-slate-200 p-0.5 text-[11px] font-bold">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateRespectExternalCalendar(
                                    evt,
                                    false
                                  )
                                }
                                className={`px-2 py-1 rounded-md transition-colors ${
                                  !evt.respectExternalCalendar
                                    ? "bg-brand-600 text-white"
                                    : "text-slate-600 hover:bg-slate-100"
                                }`}
                              >
                                Off (Stay Open)
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateRespectExternalCalendar(evt, true)
                                }
                                className={`px-2 py-1 rounded-md transition-colors ${
                                  evt.respectExternalCalendar
                                    ? "bg-brand-600 text-white"
                                    : "text-slate-600 hover:bg-slate-100"
                                }`}
                              >
                                On (Hide Conflicts)
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Host: Toggle allowed/disabled skill types (inside Settings · all coaches) */}
                        {isHost &&
                          editingFullEventId === evt.id &&
                          (evt.format || "private_slots") ===
                            "private_slots" && (
                            <div className="pt-2.5 border-t border-slate-200/80 space-y-1.5">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                Skills Allowed at This Venue (tap to disable)
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {SKILL_CATEGORIES.map((cat) => {
                                  const disabled = (
                                    evt.excludedCategories || []
                                  ).includes(cat.name);
                                  return (
                                    <button
                                      key={cat.name}
                                      type="button"
                                      onClick={() =>
                                        handleToggleCategoryOnEvent(
                                          evt,
                                          cat.name
                                        )
                                      }
                                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                        disabled
                                          ? "bg-red-50 border-red-200 text-red-700 line-through"
                                          : "bg-white border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                                      }`}
                                    >
                                      {disabled ? "✕ " : "✓ "}
                                      {cat.name}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                        </div>
                      )}

                      {/* Secondary Host Controls: Co-Coach Invite, Add Coach & Hold-to-Delete */}
                      {isHost && (
                        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {isPastClinic ? (
                              <span className="text-[11px] font-medium text-slate-500">
                                Completed clinic · past record
                              </span>
                            ) : (
                            <>
                            <button
                              type="button"
                              onClick={() =>
                                copyLink(`inv_${evt.id}`, inviteUrl)
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-semibold"
                            >
                              {copiedKey === `inv_${evt.id}` ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  Copied invite!
                                </>
                              ) : (
                                <>
                                  <UserPlus className="w-3 h-3" />
                                  Copy co-coach invite
                                </>
                              )}
                            </button>

                            {unaddedCoaches.length > 0 && (
                              <select
                                defaultValue=""
                                onChange={(e) => {
                                  if (e.target.value) {
                                    handleAddCoachToEvent(
                                      evt.id,
                                      e.target.value
                                    );
                                    e.target.value = "";
                                  }
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700"
                              >
                                <option value="">+ Add coach...</option>
                                {unaddedCoaches.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            )}
                            </>
                            )}
                          </div>

                          <HoldToConfirmButton
                            label="Delete"
                            holdingLabel="Hold..."
                            ariaLabel={`Hold to delete ${evt.title}`}
                            onConfirm={() => handleDeleteEvent(evt.id)}
                            icon={<Trash2 className="w-3.5 h-3.5" />}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-red-600 border border-transparent hover:border-red-200 hover:bg-red-50"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* CREATE NEW POP-UP CLINIC FORM (Opens right under "+ New clinic" button) */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateEvent}
            className="order-1 bg-white rounded-2xl border border-brand-200 shadow-card p-5 sm:p-6 space-y-4 overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base text-slate-900">
                Host a Travel Trip or Pop-Up Clinic
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                aria-label="Close new clinic form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

          {/* 3-Format Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Event Format *
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                {
                  id: "private_slots" as PopUpEventFormat,
                  label: "1-on-1 Slots",
                  sub: "1 athlete / slot",
                },
                {
                  id: "small_group_slots" as PopUpEventFormat,
                  label: "Small-Group",
                  sub: "3–4 / hour",
                },
                {
                  id: "general_admission" as PopUpEventFormat,
                  label: "Gen Admission",
                  sub: "1 shared clinic",
                },
              ].map((opt) => {
                const active = eventFormat === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (opt.id === eventFormat) return;
                      setEventFormat(opt.id);
                      if (opt.id === "small_group_slots") {
                        setMaxAthletesPerSlot("4");
                        setPriceDollars("45");
                      } else if (opt.id === "general_admission") {
                        setMaxAthletesPerSlot("30");
                        setPriceDollars("75");
                      }
                    }}
                    className={`rounded-xl border px-2 py-2 text-left transition-all ${
                      active
                        ? "bg-brand-600 border-brand-600 text-white shadow-sm"
                        : "bg-slate-50 border-slate-200 text-slate-700 hover:border-brand-300"
                    }`}
                  >
                    <span className="block text-xs font-bold leading-tight">
                      {opt.label}
                    </span>
                    <span
                      className={`block text-[10px] mt-0.5 leading-tight ${
                        active ? "text-sky-100" : "text-slate-500"
                      }`}
                    >
                      {opt.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {eventFormat === "private_slots" && (
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-2">
              <p className="text-[11px] text-slate-600">
                Uses each coach&apos;s own lesson durations &amp; prices from{" "}
                <strong>Lessons</strong> (e.g., 30 / 60 min privates).
              </p>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Skills Allowed at This Venue (tap to disable, e.g. Tumbling)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SKILL_CATEGORIES.map((cat) => {
                    const disabled = excludedCategories.includes(cat.name);
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() =>
                          setExcludedCategories((prev) =>
                            disabled
                              ? prev.filter((c) => c !== cat.name)
                              : [...prev, cat.name]
                          )
                        }
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                          disabled
                            ? "bg-red-50 border-red-200 text-red-700 line-through"
                            : "bg-white border-emerald-200 text-emerald-800"
                        }`}
                      >
                        {disabled ? "✕ " : "✓ "}
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {eventFormat === "small_group_slots" && (
            <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3 grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-indigo-950 mb-1">
                  Athletes/Slot
                </label>
                <input
                  type="number"
                  min={2}
                  max={25}
                  value={maxAthletesPerSlot}
                  onChange={(e) => setMaxAthletesPerSlot(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-indigo-950 mb-1">
                  Slot Length
                </label>
                <select
                  value={slotDurationMinutes}
                  onChange={(e) => setSlotDurationMinutes(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs"
                >
                  <option value="30">30 min</option>
                  <option value="45">45 min</option>
                  <option value="60">60 min</option>
                  <option value="90">90 min</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-indigo-950 mb-1">
                  Price ($/ea)
                </label>
                <input
                  type="number"
                  min={5}
                  step={1}
                  value={priceDollars}
                  onChange={(e) => setPriceDollars(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-white text-xs"
                />
              </div>
            </div>
          )}

          {eventFormat === "general_admission" && (
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3 grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-emerald-950 mb-1">
                  Total Clinic Spots
                </label>
                <input
                  type="number"
                  min={2}
                  max={500}
                  value={maxAthletesPerSlot}
                  onChange={(e) => setMaxAthletesPerSlot(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-emerald-950 mb-1">
                  Flat Price ($/Athlete)
                </label>
                <input
                  type="number"
                  min={5}
                  step={1}
                  value={priceDollars}
                  onChange={(e) => setPriceDollars(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-white text-xs"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Event / Travel Trip Name *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Frederick, MD Travel Lessons"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          {/* Single Day vs Multi-Day Date Picker (iOS-friendly with Clear buttons) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Event Date(s) *
              </label>
              <SegmentedGlide
                value={dateMode}
                size="sm"
                onChange={(next) => {
                  setDateMode(next);
                  if (next === "single") {
                    setEndDate("");
                    setExtraDates([]);
                  }
                }}
                options={[
                  { value: "single", label: "Single Day" },
                  { value: "multi", label: "Multi-Day" },
                ]}
              />
            </div>

            {dateMode === "single" ? (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                />
                {date && (
                  <button
                    type="button"
                    onClick={() => setDate("")}
                    className="px-2.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 hover:bg-slate-100 shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Start Date *
                    </span>
                    {date && (
                      <button
                        type="button"
                        onClick={() => setDate("")}
                        className="text-[11px] font-semibold text-brand-600 hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-600">
                      End Date (Optional)
                    </span>
                    {endDate && (
                      <button
                        type="button"
                        onClick={() => setEndDate("")}
                        className="text-[11px] font-semibold text-red-600 hover:underline"
                      >
                        Remove End Date
                      </button>
                    )}
                  </div>
                  <input
                    type="date"
                    min={date || undefined}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  />
                </div>
                <div className="flex items-center gap-2 pt-0.5">
                  <input
                    type="date"
                    value={extraDateInput}
                    onChange={(e) => setExtraDateInput(e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        extraDateInput &&
                        !extraDates.includes(extraDateInput)
                      ) {
                        setExtraDates((prev) =>
                          [...prev, extraDateInput].sort()
                        );
                        setExtraDateInput("");
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 shrink-0"
                  >
                    + Add Day
                  </button>
                </div>
                {computedSelectedDates.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {computedSelectedDates.map((d) => (
                      <span
                        key={d}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 text-[11px] font-semibold"
                      >
                        {formatShortDate(d)}
                        {extraDates.includes(d) && (
                          <button
                            type="button"
                            onClick={() =>
                              setExtraDates((prev) =>
                                prev.filter((x) => x !== d)
                              )
                            }
                            className="text-brand-500 hover:text-brand-900 ml-0.5"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <label className="flex items-start gap-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={overrideWeeklyAvailability}
              onChange={(e) => setOverrideWeeklyAvailability(e.target.checked)}
              className="mt-0.5 rounded border-amber-400 text-brand-600 focus:ring-brand-500"
            />
            <span className="text-xs text-amber-950 leading-snug">
              <strong>Replace normal weekly availability on these dates</strong>{" "}
              — automatically blocks your regular home-gym hours so you can&apos;t
              be double-booked while traveling.
            </span>
          </label>

          {/* Split Time Blocks (e.g., 12:30 PM – 3:30 PM AND 5:00 PM – 8:00 PM) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                Time Block(s) *
              </label>
              <span className="text-[10px] text-slate-500">
                Add breaks (e.g. 12:30–3:30 &amp; 5–8)
              </span>
            </div>
            <div className="space-y-2.5">
              {timeBlocks.map((blk, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-600">
                      {timeBlocks.length > 1 ? `Session Block ${idx + 1}` : "Event Hours"}
                    </span>
                    {timeBlocks.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setTimeBlocks((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="text-[11px] font-bold text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 min-w-0">
                    <div className="min-w-0 overflow-hidden">
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                        Start Time
                      </label>
                      <input
                        type="time"
                        step={60}
                        value={blk.startTime}
                        onChange={(e) =>
                          setTimeBlocks((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, startTime: e.target.value }
                                : item
                            )
                          )
                        }
                        className="w-full min-w-0 max-w-full appearance-none block box-border px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                      />
                    </div>
                    <div className="min-w-0 overflow-hidden">
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                        End Time
                      </label>
                      <input
                        type="time"
                        step={60}
                        value={blk.endTime}
                        onChange={(e) =>
                          setTimeBlocks((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, endTime: e.target.value } : item
                            )
                          )
                        }
                        className="w-full min-w-0 max-w-full appearance-none block box-border px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                setTimeBlocks((prev) => [
                  ...prev,
                  { startTime: "17:00", endTime: "20:00" },
                ])
              }
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-brand-200 bg-brand-50/70 hover:bg-brand-100 text-brand-700 text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              Add time block
            </button>

            {eventFormat !== "general_admission" && (
              <div className="space-y-1 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Slot Spacing
                  </span>
                  <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                    {[
                      { val: -1, label: "Match lesson" },
                      { val: 45, label: "Every 45m" },
                      { val: 30, label: "Every 30m" },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() => setSlotIntervalMinutes(opt.val)}
                        className={`px-2.5 py-1 rounded-md transition-colors ${
                          slotIntervalMinutes === opt.val
                            ? "bg-white text-brand-700 shadow-xs"
                            : "text-slate-500"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  {slotIntervalMinutes === -1
                    ? "Back-to-back slots sized to each lesson (e.g., 1.5 hr in 12:30–3:30 or 12:30–4:30 → 12:30 & 2:00 only)."
                    : `Flexible start times every ${slotIntervalMinutes} min inside each time block.`}
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Host Gym Location *
              </label>
              {((locationId && locationId !== "__custom__") || showNewGymForm) && (
                <button
                  type="button"
                  onClick={() => {
                    setLocationId("");
                    setShowNewGymForm(false);
                    setGymSearch("");
                  }}
                  className="text-[11px] font-semibold text-brand-600 hover:underline"
                >
                  Search Again
                </button>
              )}
            </div>

            {(() => {
              const selectedLoc =
                locationId && locationId !== "__custom__"
                  ? allLocations.find((l) => l.id === locationId)
                  : null;
              if (selectedLoc) {
                return (
                  <div className="rounded-xl bg-brand-50 border border-brand-200 px-3 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-brand-900 truncate">
                        {selectedLoc.name}
                      </p>
                      <p className="text-[11px] text-brand-700 truncate">
                        {selectedLoc.address}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLocationId("");
                        setShowNewGymForm(false);
                        setGymSearch("");
                      }}
                      className="text-xs font-bold text-brand-700 hover:underline shrink-0"
                    >
                      Change
                    </button>
                  </div>
                );
              }

              const q = gymSearch.trim().toLowerCase();
              const filteredLocs = q
                ? allLocations
                    .filter((loc) =>
                      `${loc.name} ${loc.city} ${loc.state} ${loc.address}`
                        .toLowerCase()
                        .includes(q)
                    )
                    .slice(0, 6)
                : [];

              const norm = (s: string) =>
                s.toLowerCase().replace(/[^a-z0-9]/g, "");
              const streetPrefix = (s: string) =>
                s
                  .toLowerCase()
                  .replace(/[^a-z0-9\s]/g, " ")
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .join(" ");
              const typedNameNorm = norm(customGymName);
              const typedStreetPref = streetPrefix(customStreet);
              const typedCityNorm = norm(customCity);

              const possibleDuplicates = showNewGymForm
                ? allLocations.filter((loc) => {
                    const locNameNorm = norm(loc.name);
                    const locStreetPref = streetPrefix(loc.address);
                    const locCityNorm = norm(loc.city);
                    const nameSimilar =
                      typedNameNorm.length >= 4 &&
                      (locNameNorm.includes(typedNameNorm) ||
                        typedNameNorm.includes(locNameNorm));
                    const addressSimilar =
                      typedStreetPref.length >= 4 &&
                      /^\d+/.test(typedStreetPref) &&
                      locStreetPref === typedStreetPref &&
                      (!typedCityNorm || locCityNorm === typedCityNorm);
                    return nameSimilar || addressSimilar;
                  })
                : [];

              return (
                <div className="space-y-2">
                  {!showNewGymForm && (
                    <>
                      <input
                        type="text"
                        value={gymSearch}
                        onChange={(e) => setGymSearch(e.target.value)}
                        placeholder="Type gym name or city..."
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
                      />
                      {q && (
                        <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-1.5 space-y-1 max-h-52 overflow-y-auto">
                          {filteredLocs.map((loc) => (
                            <button
                              key={loc.id}
                              type="button"
                              onClick={() => {
                                setLocationId(loc.id);
                                setShowNewGymForm(false);
                                setGymSearch("");
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-slate-700 hover:bg-brand-50 hover:text-brand-800 transition-colors"
                            >
                              <span className="font-semibold">{loc.name}</span>{" "}
                              <span className="text-slate-500">
                                ({loc.city}, {loc.state})
                              </span>
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              setLocationId("__custom__");
                              setShowNewGymForm(true);
                              if (!customGymName.trim()) {
                                setCustomGymName(gymSearch.trim());
                              }
                            }}
                            className="w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold text-brand-700 hover:bg-brand-50 bg-white transition-colors"
                          >
                            Don&apos;t see your gym? Add it here →
                          </button>
                        </div>
                      )}
                      {!q && (
                        <button
                          type="button"
                          onClick={() => {
                            setLocationId("__custom__");
                            setShowNewGymForm(true);
                          }}
                          className="text-[11px] font-semibold text-brand-600 hover:underline"
                        >
                          Don&apos;t see your gym? Add it here
                        </button>
                      )}
                    </>
                  )}
                  {showNewGymForm && possibleDuplicates.length > 0 && (
                    <div className="rounded-xl bg-amber-50 border border-amber-300 p-2.5 space-y-1.5">
                      <p className="text-[11px] font-bold text-amber-900">
                        This looks like a gym already on CheerSphere:
                      </p>
                      {possibleDuplicates.slice(0, 2).map((dup) => (
                        <div
                          key={dup.id}
                          className="flex items-center justify-between gap-2 bg-white rounded-lg px-2.5 py-1.5 border border-amber-200"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {dup.name}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {dup.address}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setLocationId(dup.id);
                              setShowNewGymForm(false);
                              setGymSearch("");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold shrink-0"
                          >
                            Use This Gym
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {showNewGymForm && (
            <div className="rounded-xl bg-brand-50/60 border border-brand-200 p-3.5 space-y-2.5">
              <input
                type="text"
                placeholder="Gym Name (e.g., Fantasy Elite Athletics)"
                value={customGymName}
                onChange={(e) => setCustomGymName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
              <input
                type="text"
                placeholder="Street Address (e.g., 299 Bucheimer Rd)"
                value={customStreet}
                onChange={(e) => setCustomStreet(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
              <div className="grid grid-cols-5 gap-2">
                <input
                  type="text"
                  placeholder="City"
                  value={customCity}
                  onChange={(e) => setCustomCity(e.target.value)}
                  className="col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                />
                <input
                  type="text"
                  placeholder="ST"
                  maxLength={2}
                  value={customState}
                  onChange={(e) =>
                    setCustomState(e.target.value.toUpperCase())
                  }
                  className="col-span-1 px-2 py-2 rounded-lg border border-slate-200 bg-white text-xs uppercase"
                />
                <input
                  type="text"
                  placeholder="ZIP"
                  value={customZip}
                  onChange={(e) => setCustomZip(e.target.value)}
                  className="col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                />
              </div>
            </div>
          )}

          {otherCoaches.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Add Co-Coaches (Optional — can also invite via link later)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {otherCoaches.map((c) => {
                  const active = selectedCoCoachIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setSelectedCoCoachIds((prev) =>
                          active
                            ? prev.filter((id) => id !== c.id)
                            : [...prev, c.id]
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        active
                          ? "bg-brand-50 border-brand-500 text-brand-700"
                          : "bg-white border-slate-200 text-slate-600"
                      }`}
                    >
                      {active ? "✓ " : "+ "}
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Gym Waiver Link (Optional)
            </label>
            <input
              type="url"
              value={waiverUrl}
              onChange={(e) => setWaiverUrl(e.target.value)}
              placeholder="e.g., https://waiver.smartwaiver.com/... (parents see a waiver disclaimer either way)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Details / Notes for Parents (Optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., 1-on-1 tumbling, coed & all-girl stunt privates with Zach, Antonella, and Teddy!"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          {formError && (
            <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
              {formError}
            </p>
          )}

          {(() => {
            const validDraftBlocks = timeBlocks.filter(
              (b) => b.startTime && b.endTime && b.endTime > b.startTime
            );
            const draftConflicts = findOverlappingBusyBlocks(
              calendarBusyBlocks,
              computedSelectedDates.map((d) => ({
                date: d,
                windows: validDraftBlocks,
              }))
            );
            if (draftConflicts.length === 0) return null;
            return (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-950 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  Heads up — overlaps your personal calendar
                </p>
                <ul className="space-y-0.5 pl-5 list-disc text-[11px]">
                  {draftConflicts.slice(0, 3).map((c, idx) => (
                    <li key={`${c.date}-${c.startMin}-${idx}`}>
                      <span className="font-semibold">{c.summary}</span> (
                      {formatShortDate(c.date)} ·{" "}
                      {c.allDay
                        ? "All day"
                        : `${formatMinutes12h(c.startMin)}–${formatMinutes12h(
                            c.endMin
                          )}`}
                      )
                    </li>
                  ))}
                  {draftConflicts.length > 3 && (
                    <li className="text-amber-800">
                      +{draftConflicts.length - 3} more conflict
                      {draftConflicts.length - 3 === 1 ? "" : "s"}
                    </li>
                  )}
                </ul>
                <p className="text-[11px] text-amber-800">
                  Your clinic will still stay bookable by default (you can turn
                  on calendar blocking later in clinic Settings).
                </p>
              </div>
            );
          })()}

          <button
            type="submit"
            disabled={creating}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm disabled:opacity-75 transition-all active:scale-[0.98]"
          >
            {creating ? (
              <>
                <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                Creating Clinic...
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                Create Pop-Up Clinic
              </>
            )}
          </button>

          {formMsg && (
            <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl">
              {formMsg}
            </p>
          )}
          </form>
        )}
      </div>

      {/* Secondary Collapsible Step-by-Step Help Guide (Below Upcoming Clinics) */}
      <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-100/70 transition-colors"
        >
          <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
            <HelpCircle className="w-4 h-4 text-brand-600 shrink-0" />
            How to host &amp; manage a pop-up clinic
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 shrink-0">
            {showGuide ? "Hide" : "Show"}
            {showGuide ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </span>
        </button>

        {showGuide && (
          <div className="px-4 pb-4 pt-2.5 border-t border-slate-200/70 space-y-3 text-xs text-slate-700 leading-relaxed">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="rounded-xl bg-white border border-slate-200/70 p-2.5">
                <p className="font-bold text-slate-900">1-on-1 Lesson Slots</p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Single athlete per time slot using each coach&apos;s own
                  lessons &amp; rates.
                </p>
              </div>
              <div className="rounded-xl bg-white border border-slate-200/70 p-2.5">
                <p className="font-bold text-slate-900">
                  Small-Group Class Slots
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  3–4 athletes per hour slot with live{" "}
                  <strong>spots left</strong> at your set price.
                </p>
              </div>
              <div className="rounded-xl bg-white border border-slate-200/70 p-2.5">
                <p className="font-bold text-slate-900">
                  General Admission Clinic
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  One shared 2–3 hr clinic block with flat price &amp; total
                  spot cap.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="font-bold text-slate-900 mb-1">
                  Host Setup (3 Steps)
                </p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    Tap <strong>+ New clinic</strong>, pick your format, date(s),
                    and gym address.
                  </li>
                  <li>
                    Optionally add co-coaches now — or tap{" "}
                    <strong>Copy co-coach invite</strong> later.
                  </li>
                  <li>
                    Tap <strong>Copy booking link</strong> to share on Instagram
                    &amp; flyers.
                  </li>
                </ol>
              </div>
              <div>
                <p className="font-bold text-slate-900 mb-1">
                  Co-Coaches (Edit Your Own Times)
                </p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    Open <strong>Coach Hub</strong> →{" "}
                    <strong>Pop-Up Events</strong>.
                  </li>
                  <li>
                    Tap <strong>My hours &amp; lessons · just me</strong> to set
                    your own blocks or clinic-only offers.
                  </li>
                  <li>
                    All signups route to <strong>Bookings</strong> and sync to
                    your calendar.
                  </li>
                </ol>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
