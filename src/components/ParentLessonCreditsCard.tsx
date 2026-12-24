"use client";

import Link from "next/link";
import { ArrowRight, Ticket } from "lucide-react";

export interface AccountLessonCredit {
  id: string;
  coachId: string;
  coachName: string;
  coachSlug: string | null;
  amountCents: number;
  originalBookingId: string;
  status: "available" | "redeemed" | "expired";
  createdAt: string;
  expiresAt: string | null;
}

interface ParentLessonCreditsCardProps {
  credits: AccountLessonCredit[];
  totalAvailableCents: number;
  loading: boolean;
  email: string;
}

function formatCreditAmount(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars)
    ? `$${dollars}`
    : `$${dollars.toFixed(2)}`;
}

function formatCreditDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function ParentLessonCreditsCard({
  credits,
  totalAvailableCents,
  loading,
  email,
}: ParentLessonCreditsCardProps) {
  const available = credits.filter((c) => c.status === "available");
  const history = credits.filter((c) => c.status !== "available");

  return (
    <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
          <Ticket className="w-5 h-5 text-brand-600 shrink-0" />
          My Lesson Credits
        </h2>
        {totalAvailableCents > 0 && (
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
            {formatCreditAmount(totalAvailableCents)} Available
          </span>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Checking your lesson credits...</p>
      ) : credits.length === 0 ? (
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-1.5">
          <p className="text-sm text-slate-700 font-medium">
            No lesson credits on {email} yet.
          </p>
          <p className="text-xs text-slate-500 leading-relaxed">
            If you cancel a booked lesson, CheerSphere automatically issues a
            lesson credit with that same coach here (no cash refunds). Full
            refunds apply only if a coach cancels.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {available.length > 0 && (
            <div className="space-y-2.5">
              {available.map((credit) => (
                <div
                  key={credit.id}
                  className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display font-extrabold text-base text-slate-900">
                        {formatCreditAmount(credit.amountCents)}
                      </span>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                        Available
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-800">
                      Valid with {credit.coachName}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Issued {formatCreditDate(credit.createdAt)}
                      {credit.expiresAt
                        ? ` · Expires ${formatCreditDate(credit.expiresAt)}`
                        : ""}
                      {" · "}Applies automatically at checkout when you use this
                      email.
                    </p>
                  </div>

                  <Link
                    href={`/book?coach=${encodeURIComponent(credit.coachId)}`}
                    className="w-full sm:w-auto shrink-0 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-sm transition-colors"
                  >
                    Book with {credit.coachName.split(" ")[0]}
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </Link>
                </div>
              ))}
            </div>
          )}

          {history.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Past Credits ({history.length})
              </p>
              <div className="space-y-1.5">
                {history.map((credit) => (
                  <div
                    key={credit.id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-700 truncate">
                        {formatCreditAmount(credit.amountCents)} ·{" "}
                        {credit.coachName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Issued {formatCreditDate(credit.createdAt)}
                        {credit.expiresAt
                          ? ` · Expired ${formatCreditDate(credit.expiresAt)}`
                          : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-600">
                      {credit.status === "redeemed" ? "Redeemed" : "Expired"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="pt-1">
        <Link
          href="/cancellation-policy"
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800 hover:underline"
        >
          View Cancellation &amp; Credit Policy
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
