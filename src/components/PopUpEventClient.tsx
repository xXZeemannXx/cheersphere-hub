"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { Coach, PopUpEvent, PopUpTimeBlock, Service } from "@/lib/types";
import { formatPrice } from "@/lib/data";
import { formatServiceStartingPrice } from "@/lib/pricing";
import {
  formatTime12h,
  getPopUpCoachWindowForDate,
  getPopUpCoachWindowsForDate,
  getPopUpEventDates,
} from "@/lib/availability";
import { authFetch } from "@/lib/authFetch";
import { CoachAvatar } from "./CoachAvatar";
import {
  CANCELLATION_POLICY,
  PAYMENT_POLICY,
  getSelectedPaymentCopy,
} from "@/lib/policies";

interface SlotItem {
  startTime: string;
  endTime: string;
  label: string;
  available: boolean;
  spotsTotal?: number;
  spotsRemaining?: number;
}

interface EventCoachEntry {
  coach: Coach;
  startTime: string;
  endTime: string;
  timeBlocks?: PopUpTimeBlock[];
  dayWindows?: Record<string, PopUpTimeBlock>;
  dayBlocks?: Record<string, PopUpTimeBlock[]>;
  services: Service[];
}

function formatLongDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatShortTabDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function PopUpEventClient({
  event,
  entries,
}: {
  event: PopUpEvent;
  entries: EventCoachEntry[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteCode = searchParams.get("invite") || "";
  const isValidInvite = Boolean(inviteCode && inviteCode === event.inviteCode);
  const eventFormat = event.format || "private_slots";

  const [joining, setJoining] = useState(false);
  const [joinMsg, setJoinMsg] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  const eventDates = getPopUpEventDates(event);
  const [selectedDate, setSelectedDate] = useState<string>(
    eventDates[0] || event.date
  );

  // Quick 1-step registration state for General Admission & Small-Group Class Slots
  const [quickRegTarget, setQuickRegTarget] = useState<{
    coach: Coach;
    startTime: string;
    endTime: string;
    label: string;
  } | null>(null);
  const [athleteName, setAthleteName] = useState("");
  const [athleteAge, setAthleteAge] = useState("");
  const [athleteLevel, setAthleteLevel] = useState("Level 3");
  const [parentName, setParentName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [guardianAttested, setGuardianAttested] = useState(false);
  const [waiverAcknowledged, setWaiverAcknowledged] = useState(false);
  const [acceptedCancellationPolicy, setAcceptedCancellationPolicy] =
    useState(false);
  const [paymentChoice, setPaymentChoice] = useState<"online" | "in_person">(
    "online"
  );
  const [submittingReg, setSubmittingReg] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);

  async function handleQuickRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!quickRegTarget) return;
    setRegError(null);
    const parsedAge = Number(athleteAge);
    if (!athleteAge.trim() || Number.isNaN(parsedAge) || parsedAge < 4 || parsedAge > 99) {
      setRegError("Please enter the athlete's age (4–99).");
      return;
    }
    if (parsedAge < 18 && !guardianAttested) {
      setRegError("Parent or legal guardian consent is required for athletes under 18.");
      return;
    }
    if (!waiverAcknowledged) {
      setRegError("Please acknowledge the gym waiver and cancellation policy.");
      return;
    }
    if (!acceptedCancellationPolicy) {
      setRegError(
        "Please accept the cancellation policy before confirming your spot."
      );
      return;
    }
    const willPayOnline =
      Boolean(quickRegTarget.coach.onlineCheckoutEnabled) &&
      paymentChoice === "online";
    setSubmittingReg(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: `popup_${event.id}`,
          optionId: `popup_opt_${event.id}`,
          coachId: quickRegTarget.coach.id,
          locationId: event.locationId,
          date: selectedDate,
          startTime: quickRegTarget.startTime,
          eventId: event.id,
          athleteName: athleteName.trim(),
          athleteAge: parsedAge,
          athleteLevel,
          parentName: parentName.trim() || undefined,
          contactEmail: contactEmail.trim(),
          contactPhone: contactPhone.trim(),
          notes: notes.trim() || undefined,
          guardianAttested,
          waiverAcknowledged,
          acceptedCancellationPolicy,
          acceptedCancellationPolicyAt: new Date().toISOString(),
          paymentChoice: willPayOnline ? "online" : "in_person",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRegError(data.error || "Could not complete registration.");
        return;
      }
      if (willPayOnline && data.stripeOnlineEligible && data.bookingId) {
        try {
          const stripeRes = await fetch("/api/stripe/checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode: "payment",
              bookingId: data.bookingId,
              confirmationCode: data.booking?.confirmationCode,
              contactEmail: contactEmail.trim(),
            }),
          });
          const stripeData = await stripeRes.json().catch(() => ({}));
          if (
            stripeRes.ok &&
            !stripeData.stub &&
            typeof stripeData.url === "string" &&
            stripeData.url
          ) {
            window.location.href = stripeData.url;
            return;
          }
        } catch {
          // Fall through cleanly to booking confirmation page if Stripe checkout session cannot start
        }
      }
      if (data.redirectUrl) {
        router.push(data.redirectUrl);
      } else if (data.bookingId) {
        router.push(`/booking/${data.bookingId}`);
      }
    } catch {
      setRegError("Network error while reserving your spot. Please try again.");
    } finally {
      setSubmittingReg(false);
    }
  }

  const [slotsByCoach, setSlotsByCoach] = useState<Record<string, SlotItem[]>>(
    {}
  );
  const [availErrorByCoach, setAvailErrorByCoach] = useState<
    Record<string, boolean>
  >({});
  const [availRetryTick, setAvailRetryTick] = useState(0);
  const [selectedServiceByCoach, setSelectedServiceByCoach] = useState<
    Record<string, string>
  >(() => {
    const map: Record<string, string> = {};
    for (const e of entries) {
      if (e.services[0]) map[e.coach.id] = e.services[0].id;
    }
    return map;
  });

  useEffect(() => {
    setSlotsByCoach({});
    entries.forEach((entry) => {
      const svcId =
        selectedServiceByCoach[entry.coach.id] || entry.services[0]?.id;
      const svc =
        entry.services.find((s) => s.id === svcId) || entry.services[0];
      const duration =
        eventFormat === "small_group_slots"
          ? event.slotDurationMinutes || 60
          : svc?.options?.[0]?.durationMinutes || 60;

      setAvailErrorByCoach((prev) => ({ ...prev, [entry.coach.id]: false }));
      fetch(
        `/api/availability?coachId=${encodeURIComponent(
          entry.coach.id
        )}&locationId=${encodeURIComponent(
          event.locationId
        )}&duration=${duration}&date=${encodeURIComponent(
          selectedDate
        )}&eventId=${encodeURIComponent(event.id)}`
      )
        .then((r) => {
          if (!r.ok) throw new Error("Availability unavailable");
          return r.json();
        })
        .then((data) => {
          if (Array.isArray(data?.slots)) {
            setSlotsByCoach((prev) => ({
              ...prev,
              [entry.coach.id]: data.slots,
            }));
          }
        })
        .catch(() => {
          setAvailErrorByCoach((prev) => ({ ...prev, [entry.coach.id]: true }));
        });
    });
  }, [
    entries,
    event.id,
    event.locationId,
    event.slotDurationMinutes,
    eventFormat,
    selectedDate,
    selectedServiceByCoach,
    availRetryTick,
  ]);

  async function handleJoinAsCoCoach() {
    setJoining(true);
    setJoinError(null);
    setJoinMsg(null);
    try {
      const res = await authFetch("/api/events", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: event.id,
          action: "join_invite",
          inviteCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setJoinError(
          data.error ||
            "Please sign in with your Coach account first, then click Join again."
        );
        return;
      }
      setJoinMsg(
        "You've been added to this clinic! Open your Coach Hub -> Pop-Up Events to customize your hours."
      );
    } finally {
      setJoining(false);
    }
  }

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${event.locationName} ${event.locationAddress}`
  )}`;

  return (
    <div className="max-w-5xl mx-auto px-6 sm:px-8 lg:px-10 py-8 sm:py-12 space-y-6">
      {/* Co-Coach Invite Banner */}
      {isValidInvite && (
        <div className="rounded-2xl bg-gradient-to-r from-brand-700 to-indigo-700 text-white p-5 sm:p-6 shadow-elevated space-y-3">
          <div className="flex items-start gap-3">
            <UserPlus className="w-6 h-6 text-sky-200 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-xs font-bold uppercase tracking-wider text-sky-200">
                Co-Coach Invitation
              </p>
              <h2 className="font-display font-extrabold text-lg sm:text-xl">
                You&apos;re invited to coach at {event.title}!
              </h2>
              <p className="text-xs sm:text-sm text-sky-100 mt-1">
                Join this shared event page so athletes can book your open time
                slots on {formatLongDate(event.date)} — and edit your own hours
                anytime in your Coach Hub.
              </p>
            </div>
          </div>
          {joinMsg && (
            <div className="rounded-xl bg-emerald-500/20 border border-emerald-300/40 px-3.5 py-2.5 text-xs font-semibold text-white flex items-center justify-between gap-2">
              <span>{joinMsg}</span>
              <Link
                href="/dashboard"
                className="underline font-bold shrink-0"
              >
                Open Coach Hub →
              </Link>
            </div>
          )}
          {joinError && (
            <div className="rounded-xl bg-red-500/20 border border-red-300/40 px-3.5 py-2.5 text-xs font-semibold text-white">
              {joinError}{" "}
              <Link href="/account?role=coach" className="underline font-bold">
                Sign in / Create Coach Account →
              </Link>
            </div>
          )}
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={joining}
              onClick={handleJoinAsCoCoach}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-brand-900 hover:bg-sky-50 text-xs sm:text-sm font-bold shadow-sm disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              {joining ? "Joining Clinic..." : "Join This Clinic as Co-Coach"}
            </button>
            <Link
              href="/account?role=coach"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-semibold border border-white/20"
            >
              Need a Coach Account? Sign Up Free
            </Link>
          </div>
        </div>
      )}

      {/* Event Header Card */}
      <div className="bg-brand-950 text-white rounded-3xl p-6 sm:p-9 shadow-elevated space-y-3.5">
        <h1 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight">
          {event.title}
        </h1>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-slate-200">
          <span className="inline-flex items-center gap-1.5 font-semibold text-white">
            <Calendar className="w-4 h-4 text-sky-300 shrink-0" />
            {eventDates.length > 1
              ? `${formatShortTabDate(eventDates[0])} – ${formatShortTabDate(
                  eventDates[eventDates.length - 1]
                )} (${eventDates.length} days)`
              : formatLongDate(event.date)}
          </span>
          {(() => {
            const hostEntry =
              entries.find((e) => e.coach.id === event.hostCoachId) ||
              entries[0];
            if (!hostEntry) return null;
            const wins = getPopUpCoachWindowsForDate(hostEntry, selectedDate);
            if (wins.length === 0) return null;
            return (
              <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                <Clock className="w-4 h-4 text-sky-300 shrink-0" />
                {wins
                  .map(
                    (w) =>
                      `${formatTime12h(w.startTime)} – ${formatTime12h(
                        w.endTime
                      )}`
                  )
                  .join(" & ")}{" "}
                ET
              </span>
            );
          })()}
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sky-300 hover:text-white underline underline-offset-2"
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span>
              {event.locationName} · {event.locationAddress}
            </span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>
        {event.description && (
          <p className="text-sm text-slate-300 leading-relaxed max-w-3xl">
            {event.description}
          </p>
        )}
      </div>

      {/* Gym Waiver Disclaimer Bar */}
      <div className="rounded-2xl bg-amber-50/90 border border-amber-200/90 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5 text-xs text-amber-950">
          <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p className="leading-snug">
            <strong>Gym Waiver Required:</strong>{" "}
            {event.waiverNote ||
              `All participating athletes must have a signed ${event.locationName} facility waiver prior to training.`}
          </p>
        </div>
        {event.waiverUrl && (
          <a
            href={event.waiverUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0"
          >
            Sign Gym Waiver
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {/* Multi-Day Date Selector Tabs */}
      {eventDates.length > 1 && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-3 sm:p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Select a Date
          </p>
          <div className="flex flex-wrap gap-2">
            {eventDates.map((dStr) => {
              const active = dStr === selectedDate;
              return (
                <button
                  key={dStr}
                  type="button"
                  onClick={() => setSelectedDate(dStr)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
                    active
                      ? "bg-brand-600 border-brand-600 text-white shadow-sm"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:border-brand-300"
                  }`}
                >
                  {formatShortTabDate(dStr)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* GENERAL ADMISSION CLINIC REGISTRATION VIEW */}
      {eventFormat === "general_admission" ? (
        <div className="space-y-6">
          {(() => {
            const hostEntry =
              entries.find((e) => e.coach.id === event.hostCoachId) ||
              entries[0];
            const gaSlot = hostEntry
              ? slotsByCoach[hostEntry.coach.id]?.[0]
              : undefined;
            const gaAvailFailed = hostEntry
              ? Boolean(availErrorByCoach[hostEntry.coach.id])
              : false;
            const win = hostEntry
              ? getPopUpCoachWindowForDate(hostEntry, selectedDate)
              : { startTime: "10:00", endTime: "13:00" };
            const totalSpots =
              gaSlot?.spotsTotal ?? event.maxAthletesPerSlot ?? 30;
            const spotsLeft = gaAvailFailed
              ? 0
              : gaSlot?.spotsRemaining ?? totalSpots;
            const pctFilled = gaAvailFailed
              ? 0
              : Math.min(
                  100,
                  Math.round(
                    ((totalSpots - spotsLeft) / Math.max(1, totalSpots)) * 100
                  )
                );
            const priceCents = event.priceCents || 7500;

            return (
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-card p-6 sm:p-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    {gaAvailFailed ? (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold">
                          Unable to check spots right now
                        </span>
                        <button
                          type="button"
                          onClick={() => setAvailRetryTick((t) => t + 1)}
                          className="text-xs font-bold text-brand-700 hover:underline"
                        >
                          Retry
                        </button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                        <Users className="w-3.5 h-3.5" />
                        {spotsLeft > 0
                          ? `${spotsLeft} of ${totalSpots} spots left`
                          : "Clinic Full"}
                      </span>
                    )}
                    <h2 className="font-display font-extrabold text-xl sm:text-2xl text-slate-900">
                      General Admission · {formatShortTabDate(selectedDate)}
                    </h2>
                    <p className="text-sm text-slate-600 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-brand-500" />
                      {formatTime12h(win.startTime)} –{" "}
                      {formatTime12h(win.endTime)} ET
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <p className="font-display font-extrabold text-3xl text-slate-900">
                      {formatPrice(priceCents)}
                    </p>
                    <p className="text-xs text-slate-500">
                      per athlete · {PAYMENT_POLICY.noParentBookingFeeBadge}
                    </p>
                  </div>
                </div>

                {/* Live Capacity Bar */}
                <div className="space-y-1.5">
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand-600 transition-all"
                      style={{ width: `${pctFilled}%` }}
                    />
                  </div>
                </div>

                {hostEntry && (
                  <button
                    type="button"
                    disabled={spotsLeft <= 0}
                    onClick={() =>
                      setQuickRegTarget({
                        coach: hostEntry.coach,
                        startTime: win.startTime,
                        endTime: win.endTime,
                        label: `${formatTime12h(win.startTime)} – ${formatTime12h(
                          win.endTime
                        )}`,
                      })
                    }
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-700 disabled:bg-slate-300 text-white text-sm sm:text-base font-bold shadow-sm transition-all"
                  >
                    {spotsLeft > 0 ? (
                      <>
                        Reserve Clinic Spot ({formatPrice(priceCents)})
                        <ArrowRight className="w-4 h-4" />
                      </>
                    ) : (
                      "All Clinic Spots Booked"
                    )}
                  </button>
                )}
              </div>
            );
          })()}

          {/* Coaching Staff Roster */}
          <div className="space-y-3">
            <h3 className="font-display font-extrabold text-lg text-slate-900">
              Clinic Coaching Staff ({entries.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {entries.map((entry) => (
                <div
                  key={entry.coach.id}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-4 flex items-center gap-3.5"
                >
                  <CoachAvatar coach={entry.coach} size="md" shape="rounded" />
                  <div className="min-w-0">
                    <p className="font-display font-extrabold text-base text-slate-900 truncate">
                      {entry.coach.name}
                    </p>
                    <p className="text-xs font-semibold text-brand-600 truncate">
                      {entry.coach.role}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Participating Coaches & Live Open Time Slots (1-on-1 & Small-Group) */
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-extrabold text-xl sm:text-2xl text-slate-900">
              {eventFormat === "small_group_slots"
                ? `Choose a Coach & Class Slot (${entries.length})`
                : `Choose a Coach & Time Slot (${entries.length})`}
            </h2>
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
              {entries.some((e) => e.coach.onlineCheckoutEnabled)
                ? "Pay Online or In Person"
                : "Pay Coach Directly"}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {entries.map((entry) => {
              const activeSvcId =
                selectedServiceByCoach[entry.coach.id] || entry.services[0]?.id;
              const activeSvc =
                entry.services.find((s) => s.id === activeSvcId) ||
                entry.services[0];
              const slots = slotsByCoach[entry.coach.id] || [];
              const openSlots = slots.filter((s) => s.available);

              return (
                <div
                  key={entry.coach.id}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-3.5">
                    <div className="flex items-start gap-3.5">
                      <CoachAvatar
                        coach={entry.coach}
                        size="md"
                        shape="rounded"
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display font-extrabold text-lg text-slate-900 truncate">
                          {entry.coach.name}
                        </h3>
                        <p className="text-xs font-semibold text-brand-600 truncate">
                          {entry.coach.role}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>
                            {(() => {
                              const wins = getPopUpCoachWindowsForDate(
                                entry,
                                selectedDate
                              );
                              return `Hours: ${wins
                                .map(
                                  (w) =>
                                    `${formatTime12h(w.startTime)} – ${formatTime12h(
                                      w.endTime
                                    )}`
                                )
                                .join(" & ")} ET`;
                            })()}
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Small-Group summary pill OR 1-on-1 Lesson Selector */}
                    {eventFormat === "small_group_slots" ? (
                      <div className="rounded-xl bg-indigo-50/70 border border-indigo-200/80 px-3 py-2 flex items-center justify-between text-xs">
                        <span className="font-bold text-indigo-950">
                          Small-Group Class · {event.slotDurationMinutes || 60}{" "}
                          min · Up to {event.maxAthletesPerSlot || 4} athletes
                        </span>
                        <span className="font-extrabold text-indigo-700">
                          {formatPrice(event.priceCents || 4500)}/ea
                        </span>
                      </div>
                    ) : (
                      entry.services.length > 0 && (
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                            Lesson Type
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {entry.services.map((svc) => {
                              const selected = svc.id === activeSvc?.id;
                              return (
                                <button
                                  key={svc.id}
                                  type="button"
                                  onClick={() =>
                                    setSelectedServiceByCoach((prev) => ({
                                      ...prev,
                                      [entry.coach.id]: svc.id,
                                    }))
                                  }
                                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                                    selected
                                      ? "bg-brand-600 border-brand-600 text-white"
                                      : "bg-slate-50 border-slate-200 text-slate-700 hover:border-brand-300"
                                  }`}
                                >
                                  {svc.title} ·{" "}
                                  {svc.options
                                    .map((o) => `${o.durationMinutes}m`)
                                    .join("/")} ·{" "}
                                  {formatServiceStartingPrice(svc) || formatPrice(8000)}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )
                    )}

                    {/* Open Time Pills */}
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Open Times on {formatShortTabDate(selectedDate)}
                      </p>
                      {slotsByCoach[entry.coach.id] === undefined ? (
                        <div
                          className="flex flex-wrap gap-1.5"
                          aria-label="Loading open clinic times"
                        >
                          {Array.from({ length: 5 }).map((_, sIdx) => (
                            <span
                              key={sIdx}
                              className="h-8 w-[74px] rounded-lg bg-slate-200/70 animate-pulse motion-reduce:animate-none"
                            />
                          ))}
                        </div>
                      ) : openSlots.length === 0 ? (
                        <p className="text-xs text-slate-500 bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-200/80">
                          All clinic slots are booked for this coach on this day.
                        </p>
                      ) : eventFormat === "small_group_slots" ? (
                        <div className="flex flex-wrap gap-1.5">
                          {openSlots.map((slot) => (
                            <button
                              key={slot.startTime}
                              type="button"
                              onClick={() =>
                                setQuickRegTarget({
                                  coach: entry.coach,
                                  startTime: slot.startTime,
                                  endTime: slot.endTime,
                                  label: `${slot.label} (${
                                    slot.spotsRemaining ?? 1
                                  }/${slot.spotsTotal ?? 4} spots left)`,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-900 hover:text-white border border-indigo-200 hover:border-indigo-600 text-xs font-semibold transition-colors"
                            >
                              <span>{slot.label}</span>
                              <span className="text-[10px] font-bold opacity-80">
                                · {slot.spotsRemaining}/{slot.spotsTotal} left
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {openSlots.map((slot) => (
                            <Link
                              key={slot.startTime}
                              href={`/book?coach=${encodeURIComponent(
                                entry.coach.id
                              )}&service=${encodeURIComponent(
                                activeSvc?.id || ""
                              )}&location=${encodeURIComponent(
                                event.locationId
                              )}&date=${encodeURIComponent(
                                selectedDate
                              )}&time=${encodeURIComponent(
                                slot.startTime
                              )}&event=${encodeURIComponent(event.id)}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-50 hover:bg-brand-600 text-brand-800 hover:text-white border border-brand-200 hover:border-brand-600 text-xs font-semibold transition-colors"
                            >
                              {slot.label}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {eventFormat === "private_slots" && activeSvc && (
                    <Link
                      href={`/book?coach=${encodeURIComponent(
                        entry.coach.id
                      )}&service=${encodeURIComponent(
                        activeSvc.id
                      )}&location=${encodeURIComponent(
                        event.locationId
                      )}&date=${encodeURIComponent(
                        selectedDate
                      )}&event=${encodeURIComponent(event.id)}`}
                      className="inline-flex items-center justify-center gap-1.5 w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm"
                    >
                      Book with {entry.coach.name.split(" ")[0]}
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick 1-Step Registration Modal for Small-Group & General Admission */}
      {quickRegTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Register for ${event.title}`}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setQuickRegTarget(null);
              setRegError(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-brand-950/60 backdrop-blur-sm p-3 sm:p-6"
        >
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
                  {eventFormat === "general_admission"
                    ? "General Admission Registration"
                    : "Small-Group Class Spot"}
                </p>
                <h3 className="font-display font-extrabold text-lg text-slate-900">
                  {event.title}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {formatShortTabDate(selectedDate)} · {quickRegTarget.label} ·{" "}
                  <strong>
                    {formatPrice(
                      event.priceCents ||
                        (eventFormat === "general_admission" ? 7500 : 4500)
                    )}
                  </strong>{" "}
                  {quickRegTarget.coach.onlineCheckoutEnabled
                    ? "(Pay online or in person)"
                    : "(Pay coach directly)"}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close registration"
                onClick={() => {
                  setQuickRegTarget(null);
                  setRegError(null);
                }}
                className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleQuickRegister} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Athlete Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={athleteName}
                    onChange={(e) => setAthleteName(e.target.value)}
                    placeholder="Athlete name"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Age *
                    </label>
                    <input
                      type="number"
                      min={4}
                      max={30}
                      required
                      value={athleteAge}
                      onChange={(e) => setAthleteAge(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Level
                    </label>
                    <select
                      value={athleteLevel}
                      onChange={(e) => setAthleteLevel(e.target.value)}
                      className="w-full px-2 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      {[
                        "Beginner",
                        "Level 1",
                        "Level 2",
                        "Level 3",
                        "Level 4",
                        "Level 5",
                        "Level 6 / Worlds",
                        "College",
                      ].map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Parent / Guardian Name
                  </label>
                  <input
                    type="text"
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    placeholder="Parent name"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="(555) 123-4567"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email for Confirmation *
                </label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="parent@email.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Skills / Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Working on standing tuck / coed toss"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              {Number(athleteAge) < 18 && (
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guardianAttested}
                    onChange={(e) => setGuardianAttested(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-brand-600"
                  />
                  <span>
                    I confirm I am the parent or legal guardian of this athlete.
                  </span>
                </label>
              )}

              {quickRegTarget.coach.onlineCheckoutEnabled && (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Payment Method
                  </p>
                  <div
                    role="radiogroup"
                    aria-label="Payment method"
                    className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={paymentChoice === "online"}
                      onClick={() => setPaymentChoice("online")}
                      className={`min-h-[56px] p-3 rounded-xl border text-left transition-all space-y-1 ${
                        paymentChoice === "online"
                          ? "border-brand-600 bg-brand-50/70 ring-1 ring-brand-600"
                          : "border-slate-200 bg-white hover:border-brand-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-display font-bold text-xs text-slate-900">
                          Pay Online Now
                        </span>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full whitespace-nowrap">
                          Card / Apple Pay
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-snug">
                        Secure Stripe checkout upfront.
                      </p>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={paymentChoice === "in_person"}
                      onClick={() => setPaymentChoice("in_person")}
                      className={`min-h-[56px] p-3 rounded-xl border text-left transition-all space-y-1 ${
                        paymentChoice === "in_person"
                          ? "border-brand-600 bg-brand-50/70 ring-1 ring-brand-600"
                          : "border-slate-200 bg-white hover:border-brand-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-display font-bold text-xs text-slate-900">
                          Pay Coach in Person
                        </span>
                        <span className="text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-full whitespace-nowrap">
                          $0 due now
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-snug">
                        Venmo, Zelle, or cash at clinic.
                      </p>
                    </button>
                  </div>
                </div>
              )}

              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  required
                  checked={waiverAcknowledged}
                  onChange={(e) => setWaiverAcknowledged(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-brand-600"
                />
                <span>
                  {
                    getSelectedPaymentCopy({
                      coachName: quickRegTarget.coach.name,
                      paymentMethods: quickRegTarget.coach.paymentMethods,
                      onlineEnabled: Boolean(
                        quickRegTarget.coach.onlineCheckoutEnabled
                      ),
                      choice: paymentChoice,
                    }).popupWaiverPaymentText
                  }
                </span>
              </label>

              <label className="flex items-start gap-2 text-xs text-slate-800 cursor-pointer rounded-xl bg-amber-50/70 border border-amber-200 p-3">
                <input
                  type="checkbox"
                  required
                  checked={acceptedCancellationPolicy}
                  onChange={(e) => {
                    setAcceptedCancellationPolicy(e.target.checked);
                    if (e.target.checked) setRegError(null);
                  }}
                  className="mt-0.5 rounded border-amber-400 text-brand-600 shrink-0"
                />
                <span>
                  {CANCELLATION_POLICY.checkoutAcknowledgement}{" "}
                  <a
                    href="/cancellation-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-brand-700 underline hover:text-brand-900"
                  >
                    Read policy
                  </a>
                </span>
              </label>

              {regError && (
                <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
                  {regError}
                </p>
              )}

              <button
                type="submit"
                disabled={submittingReg || !acceptedCancellationPolicy}
                className="w-full py-3 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-bold shadow-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                {submittingReg ? (
                  <>
                    <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                    Reserving Your Spot...
                  </>
                ) : quickRegTarget.coach.onlineCheckoutEnabled &&
                  paymentChoice === "online" ? (
                  "Confirm & Pay Upfront"
                ) : quickRegTarget.coach.onlineCheckoutEnabled ? (
                  "Confirm My Spot (Pay in Person)"
                ) : (
                  "Confirm My Spot"
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
