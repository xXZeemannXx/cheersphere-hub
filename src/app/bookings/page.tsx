"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, Mail, ArrowRight, ShieldCheck } from "lucide-react";
import { CANCELLATION_POLICY } from "@/lib/policies";

export default function ManageBookingsPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const trimmedCode = code.trim();
    const trimmedEmail = email.trim();
    if (!trimmedCode || !trimmedEmail) {
      setError("Please enter both your confirmation code and booking email.");
      return;
    }
    setError(null);
    setSearching(true);
    try {
      const res = await fetch(
        `/api/bookings?code=${encodeURIComponent(
          trimmedCode
        )}&email=${encodeURIComponent(trimmedEmail)}`
      );
      const data = await res.json();
      if (!res.ok || !data.booking) {
        setError(
          data.error ||
            "No booking found matching that confirmation code and email."
        );
        setSearching(false);
        return;
      }
      router.push(
        `/booking/${data.booking.id}?code=${encodeURIComponent(
          trimmedCode
        )}&email=${encodeURIComponent(trimmedEmail)}`
      );
    } catch {
      setError("Could not look up booking right now.");
      setSearching(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto px-6 sm:px-8 py-16">
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-card p-6 sm:p-10">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
          Self-Service Lookup
        </p>
        <h1 className="font-display font-extrabold text-3xl text-slate-900 mt-1">
          Manage Your Booking
        </h1>
        <p className="text-sm text-slate-600 mt-2">
          Enter your CheerSphere confirmation code and the email address used
          when booking to view your reservation, download a calendar invite, or
          cancel your session.
        </p>
        <p className="text-xs text-slate-500 mt-2 leading-relaxed">
          {CANCELLATION_POLICY.manageBookingNotice}{" "}
          <Link
            href="/cancellation-policy"
            className="font-semibold text-brand-600 hover:underline"
          >
            Read Cancellation Policy
          </Link>
        </p>

        <form onSubmit={handleLookup} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="bookings-code"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Confirmation Code
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="bookings-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. CS-8421"
                required
                className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm font-mono uppercase placeholder:text-slate-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="bookings-email"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Booking Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="bookings-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm placeholder:text-slate-500"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={searching}
            className="w-full h-12 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-sm"
          >
            {searching ? "Looking up..." : "Find My Booking"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-6 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            Have a CheerSphere account?{" "}
            <Link
              href="/account?mode=login"
              className="text-brand-600 font-semibold hover:underline"
            >
              Sign in to view all your bookings
            </Link>{" "}
            or{" "}
            <Link
              href="/book"
              className="text-brand-600 font-semibold hover:underline"
            >
              book a new session
            </Link>
            .
          </div>
        </div>
      </div>
    </div>
  );
}
