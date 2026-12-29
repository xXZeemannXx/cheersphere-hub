"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  Mail,
  MapPin,
  Search,
  User,
  Wallet,
  XCircle,
  ArrowRight,
} from "lucide-react";
import { Booking } from "@/lib/types";
import { formatPrice } from "@/lib/data";
import { formatTime12h } from "@/lib/availability";
import { authFetch } from "@/lib/authFetch";
import { HoldToConfirmButton } from "@/components/HoldToConfirmButton";
import {
  CANCELLATION_POLICY,
  getBookingPaymentDisplay,
} from "@/lib/policies";

function buildIcsContent(booking: Booking): string {
  const paymentDisplay = getBookingPaymentDisplay(booking);
  const datesToExport =
    Array.isArray(booking.seriesDates) && booking.seriesDates.length > 1
      ? booking.seriesDates
      : [booking.date];
  const startCompact = booking.startTime.replace(":", "") + "00";
  const endCompact = booking.endTime.replace(":", "") + "00";
  const events = datesToExport.flatMap((d, idx) => {
    const dateCompact = d.replace(/-/g, "");
    return [
      "BEGIN:VEVENT",
      `UID:${booking.id}${idx > 0 ? `-${idx}` : ""}@cheersphere.net`,
      `DTSTART;TZID=America/New_York:${dateCompact}T${startCompact}`,
      `DTEND;TZID=America/New_York:${dateCompact}T${endCompact}`,
      `SUMMARY:CheerSphere: ${booking.serviceTitle} with ${booking.coachName}`,
      `LOCATION:${booking.locationName}, ${booking.locationAddress}`,
      `DESCRIPTION:Confirmation ${booking.confirmationCode} for ${booking.athleteName}. ${paymentDisplay.icsPaymentNote}`,
      "END:VEVENT",
    ];
  });
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CheerSphere//Booking//EN",
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");
}

function BookingConfirmationInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [unlockCode, setUnlockCode] = useState(
    () => searchParams.get("code") || ""
  );
  const [unlockEmail, setUnlockEmail] = useState(
    () => searchParams.get("email") || ""
  );
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  async function loadBooking(codeVal: string, emailVal: string) {
    const qs = new URLSearchParams();
    if (codeVal.trim()) qs.set("code", codeVal.trim());
    if (emailVal.trim()) qs.set("email", emailVal.trim());
    const url = `/api/bookings/${params.id}${qs.toString() ? `?${qs.toString()}` : ""}`;
    const res = await authFetch(url);
    if (res.status === 401 || res.status === 403) {
      setAccessDenied(true);
      setBooking(null);
      return false;
    }
    if (!res.ok) {
      setAccessDenied(false);
      setBooking(null);
      return false;
    }
    const data = await res.json();
    setBooking(data?.booking || null);
    setAccessDenied(false);
    return Boolean(data?.booking);
  }

  useEffect(() => {
    const initialCode = searchParams.get("code") || "";
    const initialEmail = searchParams.get("email") || "";
    loadBooking(initialCode, initialEmail)
      .catch(() => {})
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!unlockCode.trim() || !unlockEmail.trim()) {
      setUnlockError("Enter both your confirmation code and booking email.");
      return;
    }
    setUnlockError(null);
    setUnlocking(true);
    try {
      const ok = await loadBooking(unlockCode, unlockEmail);
      if (!ok) {
        setUnlockError(
          "That confirmation code and email do not match this reservation."
        );
      }
    } catch {
      setUnlockError("Could not verify reservation right now.");
    } finally {
      setUnlocking(false);
    }
  }

  function handleDownloadCalendar() {
    if (!booking) return;
    const blob = new Blob([buildIcsContent(booking)], {
      type: "text/calendar;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cheersphere-${booking.confirmationCode}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCancel() {
    if (!booking || cancelling) return;
    setCancelling(true);
    try {
      const res = await authFetch(`/api/bookings/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cancel",
          code: unlockCode.trim() || booking.confirmationCode,
          email: unlockEmail.trim() || booking.contactEmail,
        }),
      });
      const data = await res.json();
      if (res.ok && data.booking) {
        setBooking(data.booking);
      }
    } finally {
      setCancelling(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center text-sm text-slate-500">
        Loading your reservation...
      </div>
    );
  }

  if (accessDenied) {
    return (
      <div className="max-w-md mx-auto px-6 py-16">
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-card p-6 sm:p-8">
          <div className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-display font-extrabold text-2xl text-slate-900">
            Verify Your Reservation
          </h1>
          <p className="text-sm text-slate-600 mt-1.5">
            To protect family privacy, enter your confirmation code and booking
            email — or sign in to your CheerSphere account.
          </p>

          <form onSubmit={handleUnlock} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Confirmation Code
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={unlockCode}
                  onChange={(e) => setUnlockCode(e.target.value)}
                  placeholder="e.g. CS-8421"
                  required
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm font-mono uppercase"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Booking Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={unlockEmail}
                  onChange={(e) => setUnlockEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm"
                />
              </div>
            </div>

            {unlockError && (
              <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {unlockError}
              </p>
            )}

            <button
              type="submit"
              disabled={unlocking}
              className="w-full h-11 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2"
            >
              {unlocking ? "Verifying..." : "View Reservation"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-xs text-slate-500 mt-5 text-center">
            Already have an account?{" "}
            <Link
              href="/account"
              className="text-brand-600 font-semibold hover:underline"
            >
              Sign in here
            </Link>
          </p>
        </div>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display font-bold text-2xl text-slate-900">
          Reservation not found
        </h1>
        <p className="text-sm text-slate-600 mt-2">
          Check your confirmation code or browse all NJ cheer offerings.
        </p>
        <Link
          href="/bookings"
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold"
        >
          Look up a reservation
        </Link>
      </div>
    );
  }

  const isCancelled = booking.status === "cancelled";
  const paymentDisplay = getBookingPaymentDisplay(booking);

  return (
    <div className="max-w-3xl mx-auto px-6 sm:px-8 py-12">
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-elevated overflow-hidden">
        <div
          className={`px-6 sm:px-10 py-8 text-white ${
            isCancelled
              ? "bg-slate-800"
              : "bg-gradient-to-br from-brand-700 to-brand-950"
          }`}
        >
          <div className="flex items-center gap-3">
            {isCancelled ? (
              <XCircle className="w-8 h-8 text-red-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-8 h-8 text-emerald-400 shrink-0" />
            )}
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-200">
                Confirmation #{booking.confirmationCode}
              </p>
              <h1 className="font-display font-extrabold text-2xl sm:text-3xl mt-0.5">
                {isCancelled ? "Reservation Cancelled" : "Slot Reserved!"}
              </h1>
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-200">
            {paymentDisplay.headerSubtext}
          </p>
        </div>

        <div className="p-6 sm:p-10 space-y-6">
          {!isCancelled && booking.rescheduledFrom && (
            <div className="rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3.5 flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-amber-950 leading-snug">
                <p className="font-bold">Lesson Time Updated by {booking.coachName}</p>
                <p className="mt-0.5">
                  Moved from{" "}
                  <span className="line-through text-amber-800/80">
                    {booking.rescheduledFrom.date} ·{" "}
                    {formatTime12h(booking.rescheduledFrom.startTime)}
                  </span>{" "}
                  to{" "}
                  <strong>
                    {booking.date} · {formatTime12h(booking.startTime)} –{" "}
                    {formatTime12h(booking.endTime)} ET
                  </strong>
                  . Tap <strong>Add to Calendar</strong> below to update your
                  calendar invite.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pb-6 border-b border-slate-100">
            <div className="flex items-start gap-3">
              <Calendar className="w-5 h-5 text-brand-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Date &amp; Time
                </p>
                <p className="font-bold text-slate-900 mt-0.5">
                  {booking.date}
                </p>
                <p className="text-sm text-slate-600">
                  {formatTime12h(booking.startTime)} –{" "}
                  {formatTime12h(booking.endTime)} ET
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-brand-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Location
                </p>
                <p className="font-bold text-slate-900 mt-0.5">
                  {booking.locationName}
                </p>
                <p className="text-xs text-slate-600">
                  {booking.locationAddress}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <User className="w-5 h-5 text-brand-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Lesson &amp; Coach
                </p>
                <p className="font-bold text-slate-900 mt-0.5">
                  {booking.serviceTitle}
                </p>
                <p className="text-sm text-slate-600">
                  Coach {booking.coachName} · {booking.durationMinutes} min
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Wallet className="w-5 h-5 text-brand-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">
                  {paymentDisplay.sectionHeading}
                </p>
                <p className="font-display font-extrabold text-lg text-slate-900 mt-0.5">
                  {formatPrice(booking.priceCents)}{" "}
                  <span className="text-xs font-semibold text-emerald-700">
                    ({paymentDisplay.statusLabel})
                  </span>
                </p>
                <p className="text-xs text-slate-500">
                  {paymentDisplay.methodsLine}
                </p>
                {paymentDisplay.showCoachInstructions &&
                  booking.coachPaymentInstructions && (
                    <p className="text-xs font-medium text-brand-700 mt-1">
                      {booking.coachPaymentInstructions}
                    </p>
                  )}
              </div>
            </div>
          </div>

          {!isCancelled &&
            Array.isArray(booking.seriesDates) &&
            booking.seriesDates.length > 1 && (
              <div className="rounded-2xl bg-brand-50/70 border border-brand-200 px-4 py-3 text-xs text-brand-950 space-y-1">
                <p className="font-bold">
                  Weekly Recurring Series ({booking.seriesDates.length} dates booked)
                </p>
                <p>
                  <strong>Dates:</strong> {booking.seriesDates.join(" · ")}
                </p>
                {booking.skippedSeriesDates &&
                  booking.skippedSeriesDates.length > 0 && (
                    <p className="text-amber-900">
                      <strong>Skipped (unavailable):</strong>{" "}
                      {booking.skippedSeriesDates.join(", ")}
                    </p>
                  )}
              </div>
            )}

          <div className="rounded-2xl bg-slate-50 p-5 text-sm space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
              Athlete Information
            </p>
            <p className="text-slate-800">
              <strong>Athlete:</strong> {booking.athleteName} (Age{" "}
              {booking.athleteAge} · {booking.athleteLevel})
            </p>
            {booking.parentName && (
              <p className="text-slate-800">
                <strong>Parent / Guardian:</strong> {booking.parentName}
              </p>
            )}
            <p className="text-slate-800">
              <strong>Contact:</strong> {booking.contactEmail} ·{" "}
              {booking.contactPhone}
            </p>
            {booking.notes && (
              <p className="text-slate-700 pt-1">
                <strong>Training Notes:</strong> {booking.notes}
              </p>
            )}
          </div>

          {!isCancelled && booking.emailNotificationPreview && (
            <div className="rounded-2xl border border-brand-100 bg-brand-50/50 p-4 text-xs space-y-1">
              <p className="font-bold text-brand-900 inline-flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-brand-600" />
                {booking.emailNotificationPreview.deliveredVia === "resend_live"
                  ? `Confirmation email sent to ${booking.contactEmail}`
                  : "Save your confirmation code above for your records"}
              </p>
              <p className="text-slate-600">
                Use code <strong className="font-mono">{booking.confirmationCode}</strong> and{" "}
                <strong>{booking.contactEmail}</strong> on Manage Booking anytime to view or cancel.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap gap-3">
              {!isCancelled && (
                <button
                  type="button"
                  onClick={handleDownloadCalendar}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  Add to Calendar (.ics)
                </button>
              )}
              <Link
                href="/browse"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold"
              >
                Explore All Cheer
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {!isCancelled && (
              <HoldToConfirmButton
                label={cancelling ? "Cancelling..." : "Hold to Cancel"}
                holdingLabel="Keep holding..."
                disabled={cancelling}
                onConfirm={handleCancel}
                icon={<Clock className="w-4 h-4" />}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-red-600 border border-red-200/80 hover:bg-red-50 transition-colors"
              />
            )}
          </div>

          {!isCancelled && (
            <p className="text-xs text-slate-500 leading-relaxed pt-2 border-t border-slate-100">
              {CANCELLATION_POLICY.manageBookingNotice}{" "}
              <Link
                href="/cancellation-policy"
                className="font-semibold text-brand-600 hover:underline"
              >
                Read Cancellation Policy
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function BookingConfirmationPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-3xl mx-auto px-4 py-20 text-center text-sm text-slate-500">
          Loading your reservation...
        </div>
      }
    >
      <BookingConfirmationInner />
    </Suspense>
  );
}
