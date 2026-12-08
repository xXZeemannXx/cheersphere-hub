"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { Coach, PopUpEvent, Service } from "@/lib/types";
import { formatPrice } from "@/lib/data";
import { formatTime12h, getPopUpCoachWindowForDate, getPopUpEventDates } from "@/lib/availability";
import { authFetch } from "@/lib/authFetch";
import { CoachAvatar } from "./CoachAvatar";

interface SlotItem {
  startTime: string;
  endTime: string;
  label: string;
  available: boolean;
}

interface EventCoachEntry {
  coach: Coach;
  startTime: string;
  endTime: string;
  dayWindows?: Record<string, { startTime: string; endTime: string }>;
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
  const searchParams = useSearchParams();
  const inviteCode = searchParams.get("invite") || "";
  const isValidInvite = Boolean(inviteCode && inviteCode === event.inviteCode);

  const [joining, setJoining] = useState(false);
  const [joinMsg, setJoinMsg] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  const eventDates = getPopUpEventDates(event);
  const [selectedDate, setSelectedDate] = useState<string>(
    eventDates[0] || event.date
  );

  const [slotsByCoach, setSlotsByCoach] = useState<Record<string, SlotItem[]>>(
    {}
  );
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
    entries.forEach((entry) => {
      const svcId =
        selectedServiceByCoach[entry.coach.id] || entry.services[0]?.id;
      const svc =
        entry.services.find((s) => s.id === svcId) || entry.services[0];
      const duration = svc?.options?.[0]?.durationMinutes || 60;

      fetch(
        `/api/availability?coachId=${encodeURIComponent(
          entry.coach.id
        )}&locationId=${encodeURIComponent(
          event.locationId
        )}&duration=${duration}&date=${encodeURIComponent(
          selectedDate
        )}&eventId=${encodeURIComponent(event.id)}`
      )
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (Array.isArray(data?.slots)) {
            setSlotsByCoach((prev) => ({
              ...prev,
              [entry.coach.id]: data.slots,
            }));
          }
        })
        .catch(() => {});
    });
  }, [entries, event.id, event.locationId, selectedDate, selectedServiceByCoach]);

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
      <div className="bg-brand-950 text-white rounded-3xl p-6 sm:p-9 shadow-elevated space-y-4">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-500/20 border border-brand-400/30 text-sky-200 text-xs font-bold uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          {entries.length > 1
            ? "Multi-Coach Pop-Up Clinic · No Booking Fees"
            : "Pop-Up / Travel Lessons · No Booking Fees"}
        </span>
        <h1 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight">
          {event.title}
        </h1>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-slate-200">
          <span className="inline-flex items-center gap-1.5 font-semibold text-white">
            <Calendar className="w-4 h-4 text-sky-300" />
            {eventDates.length > 1
              ? `${formatShortTabDate(eventDates[0])} – ${formatShortTabDate(
                  eventDates[eventDates.length - 1]
                )} (${eventDates.length} days)`
              : formatLongDate(event.date)}
          </span>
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

      {/* Participating Coaches & Live Open Time Slots */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-extrabold text-xl sm:text-2xl text-slate-900">
            Choose a Coach &amp; Time Slot ({entries.length})
          </h2>
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
            Pay Coach Directly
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
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {(() => {
                          const win = getPopUpCoachWindowForDate(
                            entry,
                            selectedDate
                          );
                          return `Hours: ${formatTime12h(
                            win.startTime
                          )} – ${formatTime12h(win.endTime)} ET`;
                        })()}
                      </p>
                    </div>
                  </div>

                  {/* Lesson Selector for this Coach */}
                  {entry.services.length > 0 && (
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
                              {svc.title} (
                              {formatPrice(svc.options[0]?.priceCents || 8000)})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Open Time Pills */}
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Open Times on {formatShortTabDate(selectedDate)}
                    </p>
                    {openSlots.length === 0 ? (
                      <p className="text-xs text-slate-500 bg-slate-50 rounded-xl px-3 py-2.5 border border-slate-200/80">
                        {slots.length === 0
                          ? "Loading open slots..."
                          : "All clinic slots are booked for this coach on this day."}
                      </p>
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

                {activeSvc && (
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
    </div>
  );
}
