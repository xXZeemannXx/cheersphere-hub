"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, Mail, ShieldCheck } from "lucide-react";
import { LOCATIONS } from "@/lib/data";
import { GymLocation } from "@/lib/types";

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
      <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-10 md:py-14">
        {/* Compact Mobile Footer */}
        <div className="md:hidden space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <img
                src="/images/cheersphere-logo.png"
                alt="CheerSphere"
                className="w-9 h-9 rounded-full bg-white p-0.5 object-contain shrink-0"
              />
              <div>
                <span className="font-display font-bold text-base text-white block leading-none">
                  CheerSphere
                </span>
                <span className="text-[11px] text-slate-400">
                  All Cheer · Coaches &amp; Gyms
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" />
              Free to Book
            </span>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm pt-2 border-t border-slate-800/80">
            <Link href="/browse" className="hover:text-white transition-colors">
              Explore All Cheer
            </Link>
            <Link href="/coaches" className="hover:text-white transition-colors">
              Coaches
            </Link>
            <Link href="/gyms" className="hover:text-white transition-colors">
              Gyms &amp; Rentals
            </Link>
            <Link href="/account" className="hover:text-white transition-colors">
              Account / Sign Up
            </Link>
            <Link
              href="/dashboard"
              className="hover:text-white transition-colors text-slate-400"
            >
              Admin &amp; Coach Hub
            </Link>
          </div>
        </div>

        {/* Full Desktop Footer */}
        <div className="hidden md:grid md:grid-cols-4 gap-10">
          {/* Brand */}
          <div className="md:col-span-1 space-y-4">
            <div className="flex items-center gap-2.5">
              <img
                src="/images/cheersphere-logo.png"
                alt="CheerSphere"
                className="w-9 h-9 rounded-full bg-white p-0.5 object-contain shrink-0"
              />
              <span className="font-display font-bold text-lg text-white">
                CheerSphere
              </span>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">
              Every cheer coach, class, clinic, and gym floor rental in one open
              marketplace — built for parents, athletes, coaches, and gyms
              everywhere.
            </p>
            <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
              <ShieldCheck className="w-4 h-4" />
              Free to Book · Pay Coach Directly
            </div>
          </div>

          {/* Explore */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
              Explore Training
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href="/browse"
                  className="hover:text-white transition-colors"
                >
                  All Private Lessons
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
                  href="/browse?category=Flyer%20Training"
                  className="hover:text-white transition-colors"
                >
                  Flyer Training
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
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
              Recently Added Training Locations
            </h3>
            <ul className="space-y-3 text-sm">
              {recentLocations.map((loc) => (
                <li key={loc.id} className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-brand-400 shrink-0 mt-0.5" />
                  <div>
                    <Link
                      href={`/gyms#${loc.slug}`}
                      className="text-slate-200 hover:text-white font-medium block"
                    >
                      {loc.name}
                    </Link>
                    <span className="text-xs text-slate-400">
                      {loc.city}, {loc.state}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Support & Account */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
              Support &amp; Policies
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link
                  href="/bookings"
                  className="hover:text-white transition-colors"
                >
                  Manage or Cancel a Booking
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
              <li className="pt-1">
                <a
                  href="mailto:cheerspheresupport@gmail.com"
                  className="inline-flex items-center gap-2 text-brand-300 hover:text-white transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  cheerspheresupport@gmail.com
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 md:mt-12 pt-6 md:pt-8 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1">
            <p>© {new Date().getFullYear()} CheerSphere LLC.</p>
            <Link href="/terms" className="hover:text-white transition-colors">
              Terms of Service
            </Link>
            <Link href="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
          </div>
          <p>Free cancellation or reschedule up to 24 hours before your session.</p>
        </div>
      </div>
    </footer>
  );
}
