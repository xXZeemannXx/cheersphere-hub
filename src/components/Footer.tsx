"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, Mail, ShieldCheck } from "lucide-react";
import { LOCATIONS } from "@/lib/data";
import { GymLocation } from "@/lib/types";
import { CANCELLATION_POLICY, PAYMENT_POLICY } from "@/lib/policies";

export function Footer() {
  const [recentLocations, setRecentLocations] = useState<GymLocation[]>(
    [...LOCATIONS].reverse().slice(0, 3)
  );

  useEffect(() => {
    fetch("/api/locations")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.locations) && data.locations.length > 0) {
          setRecentLocations(
            [...(data.locations as GymLocation[])].reverse().slice(0, 3)
          );
        }
      })
      .catch(() => {});
  }, []);

  return (
    <footer className="bg-brand-950 text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-5 md:py-8">
        {/* Compact Mobile Footer */}
        <div className="md:hidden space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <img
                src="/images/cheersphere-logo.png"
                alt="CheerSphere"
                className="w-7 h-7 rounded-full bg-white p-0.5 object-contain shrink-0"
              />
              <span className="font-display font-bold text-sm text-white leading-none">
                CheerSphere
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              {PAYMENT_POLICY.noParentBookingFeePill}
            </span>
          </div>

          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs pt-2 border-t border-slate-800/80">
            <Link href="/browse" className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors">
              Explore
            </Link>
            <Link href="/coaches" className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors">
              Coaches
            </Link>
            <Link href="/gyms" className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors">
              Gyms
            </Link>
            <Link href="/account" className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors">
              Account
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors text-slate-300"
            >
              Coach Hub
            </Link>
            <Link href="/terms" className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors text-slate-300">
              Terms
            </Link>
            <Link href="/privacy" className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors text-slate-300">
              Privacy
            </Link>
            <Link
              href="/cancellation-policy"
              className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors text-slate-300"
            >
              Cancellation Policy
            </Link>
          </div>
          <div className="text-[11px] text-slate-300 space-y-0.5">
            <a
              href="mailto:cheerspheresupport@gmail.com"
              className="inline-flex items-center min-h-[28px] py-1 gap-1 text-brand-300 hover:text-white transition-colors"
            >
              <Mail className="w-3 h-3" />
              cheerspheresupport@gmail.com
            </a>
            <p>CheerSphere LLC · New Jersey</p>
          </div>
        </div>

        {/* Compact Desktop Footer */}
        <div className="hidden md:grid md:grid-cols-4 gap-6">
          {/* Brand */}
          <div className="md:col-span-1 space-y-2.5">
            <div className="flex items-center gap-2">
              <img
                src="/images/cheersphere-logo.png"
                alt="CheerSphere"
                className="w-7 h-7 rounded-full bg-white p-0.5 object-contain shrink-0"
              />
              <span className="font-display font-bold text-base text-white">
                CheerSphere
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Every cheer coach, class, clinic, and gym floor rental in one open
              marketplace.
            </p>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              {PAYMENT_POLICY.marketplaceTagline}
            </div>
          </div>

          {/* Explore */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white mb-2.5">
              Explore Training
            </h3>
            <ul className="space-y-1.5 text-xs">
              <li>
                <Link
                  href="/browse"
                  className="hover:text-white transition-colors"
                >
                  All Offerings
                </Link>
              </li>
              <li>
                <Link
                  href="/browse?category=Coed%20Stunting"
                  className="hover:text-white transition-colors"
                >
                  Coed Stunting
                </Link>
              </li>
              <li>
                <Link
                  href="/browse?category=Tumbling"
                  className="hover:text-white transition-colors"
                >
                  Private Tumbling
                </Link>
              </li>
              <li>
                <Link
                  href="/coaches"
                  className="hover:text-white transition-colors"
                >
                  Meet the Coaches
                </Link>
              </li>
            </ul>
          </div>

          {/* Locations */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white mb-2.5">
              Recently Added Locations
            </h3>
            <ul className="space-y-1.5 text-xs">
              {recentLocations.map((loc) => (
                <li key={loc.id} className="flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-brand-400 shrink-0 mt-0.5" />
                  <div className="leading-tight">
                    <Link
                      href={`/gyms#${loc.slug}`}
                      className="text-slate-200 hover:text-white font-medium"
                    >
                      {loc.name}
                    </Link>{" "}
                    <span className="text-[11px] text-slate-300">
                      ({loc.city}, {loc.state})
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Support & Account */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-white mb-2.5">
              Support &amp; Policies
            </h3>
            <ul className="space-y-1.5 text-xs">
              <li>
                <Link
                  href="/bookings"
                  className="hover:text-white transition-colors"
                >
                  Manage or Cancel Booking
                </Link>
              </li>
              <li>
                <Link
                  href="/dashboard"
                  className="hover:text-white transition-colors"
                >
                  Admin &amp; Coach Hub
                </Link>
              </li>
              <li>
                <a
                  href="mailto:cheerspheresupport@gmail.com"
                  className="inline-flex items-center gap-1.5 text-brand-300 hover:text-white transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  cheerspheresupport@gmail.com
                </a>
              </li>
              <li className="text-[11px] text-slate-300">
                CheerSphere LLC · New Jersey
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-4 md:mt-6 pt-3.5 md:pt-4 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-300">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3.5 gap-y-0.5">
            <p>© {new Date().getFullYear()} CheerSphere LLC.</p>
            <Link href="/terms" className="inline-flex items-center min-h-[28px] py-1 md:min-h-0 md:py-0 hover:text-white transition-colors">
              Terms
            </Link>
            <Link href="/privacy" className="inline-flex items-center min-h-[28px] py-1 md:min-h-0 md:py-0 hover:text-white transition-colors">
              Privacy
            </Link>
            <Link
              href="/cancellation-policy"
              className="inline-flex items-center min-h-[28px] py-1 md:min-h-0 md:py-0 hover:text-white transition-colors"
            >
              Cancellation Policy
            </Link>
          </div>
          <Link
            href="/cancellation-policy"
            className="hidden sm:block hover:text-white transition-colors"
          >
            {CANCELLATION_POLICY.footerSummary}
          </Link>
        </div>
      </div>
    </footer>
  );
}
