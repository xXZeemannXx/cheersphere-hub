"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, ChevronDown, ChevronUp, Clock } from "lucide-react";

interface UpcomingDate {
  date: string;
  dayLabel: string;
  monthDay: string;
  openCount: number;
}

interface SlotItem {
  startTime: string;
  endTime: string;
  label: string;
  available: boolean;
}

interface CoachAvailabilityPreviewProps {
  coachId: string;
  coachFirstName: string;
  locationId: string;
  locationName?: string;
  defaultOpen?: boolean;
  compact?: boolean;
}

export function CoachAvailabilityPreview({
  coachId,
  coachFirstName,
  locationId,
  locationName,
  defaultOpen = false,
  compact = false,
}: CoachAvailabilityPreviewProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [loading, setLoading] = useState(false);
  const [dates, setDates] = useState<UpcomingDate[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [loadedOnce, setLoadedOnce] = useState(false);

  useEffect(() => {
    if (!open || !locationId) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          coachId,
          locationId,
          duration: "60",
        });
        if (selectedDate) params.set("date", selectedDate);
        const res = await fetch(`/api/availability?${params.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        setDates(data.upcomingDates || []);
        if (data.selectedDate && !selectedDate) {
          setSelectedDate(data.selectedDate);
        }
        setSlots((data.slots || []).filter((s: SlotItem) => s.available));
        setLoadedOnce(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [open, coachId, locationId, selectedDate]);

  if (compact && !open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:text-brand-800 bg-brand-50/80 hover:bg-brand-100/80 border border-brand-200/80 px-2.5 py-1 rounded-lg transition-colors"
      >
        <Calendar className="w-3 h-3" />
        See Open Times
        <ChevronDown className="w-3 h-3" />
      </button>
    );
  }

  return (
    <div
      className={
        compact
          ? "mt-2.5 rounded-xl bg-slate-50 border border-slate-200/90 p-3 space-y-2.5"
          : "bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6 space-y-4"
      }
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-brand-600 shrink-0" />
          <div>
            <p
              className={
                compact
                  ? "text-xs font-bold text-slate-900"
                  : "font-display font-bold text-base text-slate-900"
              }
            >
              {coachFirstName}&apos;s Upcoming Open Times
            </p>
            {locationName && (
              <p className="text-[11px] text-slate-500">
                Showing live availability at {locationName}
              </p>
            )}
          </div>
        </div>
        {compact && (
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
          >
            Hide
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {loading && !loadedOnce ? (
        <p className="text-xs text-slate-500 py-1">
          Checking open times...
        </p>
      ) : dates.length === 0 ? (
        <p className="text-xs text-slate-500">
          No open slots posted in the next 3 weeks — check back soon or view
          other gyms.
        </p>
      ) : (
        <>
          <div className="flex overflow-x-auto no-scrollbar gap-1.5 pb-0.5">
            {dates.slice(0, 6).map((d) => {
              const active = d.date === selectedDate;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => setSelectedDate(d.date)}
                  className={`px-2.5 py-1.5 rounded-lg border text-center shrink-0 transition-colors ${
                    active
                      ? "bg-brand-600 border-brand-600 text-white"
                      : "bg-white border-slate-200 text-slate-700 hover:border-brand-300"
                  }`}
                >
                  <span className="block text-[10px] font-semibold opacity-80">
                    {d.dayLabel}
                  </span>
                  <span className="block text-xs font-bold">{d.monthDay}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {loading ? (
              <div className="flex flex-wrap gap-1.5" aria-label="Loading open times">
                {Array.from({ length: compact ? 4 : 6 }).map((_, idx) => (
                  <span
                    key={idx}
                    className="h-7 w-[76px] rounded-lg bg-slate-200/70 animate-pulse motion-reduce:animate-none"
                  />
                ))}
              </div>
            ) : slots.length === 0 ? (
              <span className="text-xs text-slate-500">
                No open times on this date.
              </span>
            ) : (
              slots.slice(0, compact ? 6 : 10).map((slot) => (
                <Link
                  key={slot.startTime}
                  href={`/book?coach=${encodeURIComponent(
                    coachId
                  )}&location=${encodeURIComponent(
                    locationId
                  )}&date=${encodeURIComponent(
                    selectedDate
                  )}&time=${encodeURIComponent(slot.startTime)}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-brand-50 border border-slate-200 hover:border-brand-400 text-xs font-semibold text-slate-800 hover:text-brand-700 transition-colors"
                >
                  <Clock className="w-3 h-3 text-brand-500" />
                  {slot.label}
                </Link>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
