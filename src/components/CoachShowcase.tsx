"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Award, MapPin, RefreshCw, Star } from "lucide-react";
import {
  COACHES,
  formatPrice,
  getLowestPriceCents,
  getServicesByCoach,
} from "@/lib/data";
import { CoachAvatar } from "./CoachAvatar";

export function CoachShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % COACHES.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  function handleNext() {
    setActiveIndex((prev) => (prev + 1) % COACHES.length);
  }

  const activeCoach = COACHES[activeIndex];
  const activeServices = getServicesByCoach(activeCoach.id);
  const activeLowest = Math.min(
    ...activeServices.map((s) => getLowestPriceCents(s))
  );

  return (
    <div>
      <div className="flex items-end justify-between gap-4 mb-5 sm:mb-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
            Certified Coaching Roster
          </p>
          <h2 className="font-display font-extrabold text-xl sm:text-3xl text-slate-900 mt-0.5 sm:mt-1">
            Meet the Coaches
          </h2>
        </div>

        <button
          type="button"
          onClick={handleNext}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-brand-50 border border-slate-200 hover:border-brand-300 text-xs sm:text-sm font-semibold text-brand-700 shadow-sm active:scale-95 transition-all shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Next Coach ({activeIndex + 1}/{COACHES.length})
        </button>
      </div>

      {/* Mobile / Tablet: Auto-Rotating Single Coach Card */}
      <div className="lg:hidden">
        <div
          key={activeCoach.id}
          className="animate-step-forward bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-start gap-3.5">
              <CoachAvatar coach={activeCoach} size="lg" shape="rounded" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-base text-slate-900 truncate">
                    {activeCoach.name}
                  </h3>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full shrink-0">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    {activeCoach.rating.toFixed(1)}
                  </span>
                </div>
                <p className="text-xs font-semibold text-brand-600 mt-0.5 line-clamp-1">
                  {activeCoach.role}
                </p>
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  {activeCoach.city}, {activeCoach.state} ·{" "}
                  {activeCoach.yearsExperience}+ yrs
                </p>
              </div>
            </div>

            <p className="mt-3.5 text-sm text-slate-600 leading-relaxed">
              {activeCoach.headline}
            </p>

            <div className="mt-3.5 flex flex-wrap gap-1.5">
              {activeCoach.certifications.slice(0, 3).map((cert) => (
                <span
                  key={cert}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold"
                >
                  <Award className="w-3 h-3 text-brand-600" />
                  {cert}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <div className="text-xs text-slate-500">
              <span className="font-bold text-slate-900 text-sm">
                From {formatPrice(activeLowest)}
              </span>{" "}
              · {activeServices.length} lessons
            </div>
            <div className="flex items-center gap-1.5">
              <Link
                href={`/coaches/${activeCoach.slug}`}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                Profile
              </Link>
              <Link
                href={`/book?coach=${activeCoach.id}`}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white transition-colors"
              >
                Book
              </Link>
            </div>
          </div>
        </div>

        {/* Indicator Dots */}
        <div className="mt-4 flex items-center justify-center gap-2">
          {COACHES.map((c, idx) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`View ${c.name}`}
              className={`h-2 rounded-full transition-all duration-300 ${
                idx === activeIndex
                  ? "w-7 bg-brand-600"
                  : "w-2 bg-slate-300 hover:bg-slate-400"
              }`}
            />
          ))}
        </div>
      </div>

      {/* Desktop: 3-Column Roster with Rotating Highlight */}
      <div className="hidden lg:grid lg:grid-cols-3 lg:gap-6">
        {COACHES.map((coach, idx) => {
          const coachServices = getServicesByCoach(coach.id);
          const lowest = Math.min(
            ...coachServices.map((s) => getLowestPriceCents(s))
          );
          const isHighlighted = idx === activeIndex;
          return (
            <div
              key={coach.id}
              onClick={() => setActiveIndex(idx)}
              className={`h-full bg-white rounded-2xl border transition-all duration-300 p-6 flex flex-col justify-between cursor-pointer ${
                isHighlighted
                  ? "border-brand-500 shadow-elevated ring-2 ring-brand-500/15 -translate-y-1"
                  : "border-slate-200/90 shadow-card hover:border-brand-300"
              }`}
            >
              <div>
                <div className="flex items-start gap-4">
                  <CoachAvatar coach={coach} size="lg" shape="rounded" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-lg text-slate-900 truncate">
                        {coach.name}
                      </h3>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full shrink-0">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {coach.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-brand-600 mt-0.5 line-clamp-1">
                      {coach.role}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      {coach.city}, {coach.state} · {coach.yearsExperience}+ yrs
                    </p>
                  </div>
                </div>

                <p className="mt-4 text-sm text-slate-600 leading-relaxed line-clamp-2">
                  {coach.headline}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {coach.certifications.slice(0, 3).map((cert) => (
                    <span
                      key={cert}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold"
                    >
                      <Award className="w-3 h-3 text-brand-600" />
                      {cert}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="text-xs text-slate-500">
                  <span className="font-bold text-slate-900 text-sm">
                    From {formatPrice(lowest)}
                  </span>{" "}
                  · {coachServices.length} lessons
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    href={`/coaches/${coach.slug}`}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                  >
                    Profile
                  </Link>
                  <Link
                    href={`/book?coach=${coach.id}`}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white transition-colors"
                  >
                    Book
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
