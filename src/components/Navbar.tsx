"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CalendarCheck,
  ChevronRight,
  Compass,
  Home,
  LayoutDashboard,
  MapPin,
  UserPlus,
  Users,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { getLinkedCoachIdForEmail, isOwnerAdminEmail } from "@/lib/admin";

const NAV_LINKS = [
  { href: "/browse", label: "Explore", icon: Compass },
  { href: "/coaches", label: "Coaches", icon: Users },
  { href: "/gyms", label: "Gyms & Rentals", icon: MapPin },
  { href: "/account", label: "Account", icon: UserPlus },
];

const MOBILE_NAV_LINKS = [
  { href: "/", label: "Home", icon: Home },
  ...NAV_LINKS,
  { href: "/bookings", label: "Manage Booking", icon: CalendarCheck },
];

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signedInFirstName, setSignedInFirstName] = useState<string | null>(
    null
  );
  const [isCoachOrAdmin, setIsCoachOrAdmin] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    function updateUser(user: {
      email?: string;
      user_metadata?: Record<string, string>;
    } | null) {
      if (!user) {
        setSignedInFirstName(null);
        setIsCoachOrAdmin(false);
        return;
      }
      const rawName =
        user.user_metadata?.full_name || user.email?.split("@")[0] || "Account";
      setSignedInFirstName(rawName.split(" ")[0]);
      setIsCoachOrAdmin(
        user.user_metadata?.role === "coach" ||
          isOwnerAdminEmail(user.email) ||
          Boolean(getLinkedCoachIdForEmail(user.email))
      );
    }

    supabase.auth.getSession().then(({ data }) => {
      updateUser(data.session?.user ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      updateUser(session?.user ?? null);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  return (
    <>
      <header className="sticky top-0 z-50 bg-white border-b border-slate-200/80 pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10">
          <div className="flex items-center justify-between h-12 md:h-16">
            {/* Logo */}
            <Link
              href="/"
              className="flex items-center gap-2 md:gap-2.5 group"
              onClick={() => setMobileOpen(false)}
            >
              <img
                src="/images/cheersphere-logo.png"
                alt="CheerSphere"
                className="w-7 h-7 md:w-10 md:h-10 object-contain group-hover:scale-105 transition-transform"
              />
              <div className="flex flex-col">
                <span className="font-display font-extrabold text-base md:text-lg leading-none tracking-tight text-slate-900">
                  Cheer<span className="text-brand-600">Sphere</span>
                </span>
                <span className="hidden sm:block text-[10px] font-semibold uppercase tracking-wider text-slate-500 mt-0.5">
                  All Cheer · Right Here
                </span>
              </div>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-1">
              {NAV_LINKS.map((link) => {
                const active =
                  pathname === link.href ||
                  (link.href !== "/" && pathname.startsWith(link.href));
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? "bg-brand-50 text-brand-700"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                    }`}
                  >
                    {link.href === "/account" && signedInFirstName ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        {signedInFirstName}
                      </span>
                    ) : (
                      link.label
                    )}
                  </Link>
                );
              })}
            </nav>

            {/* Desktop CTA */}
            <div className="hidden md:flex items-center gap-2.5">
              {isCoachOrAdmin && (
                <Link
                  href="/dashboard"
                  className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold border transition-all ${
                    pathname.startsWith("/dashboard")
                      ? "bg-brand-950 text-white border-brand-950 shadow-sm"
                      : "bg-brand-50 hover:bg-brand-100 text-brand-800 border-brand-200"
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Coach Hub
                </Link>
              )}
              <Link
                href="/book"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm transition-all hover:shadow"
              >
                <CalendarCheck className="w-4 h-4" />
                Book a Lesson
              </Link>
            </div>

            {/* Mobile Morphing 3-Bar <-> X Button with Subtle Spin */}
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              className={`md:hidden w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-300 active:scale-90 ${
                mobileOpen
                  ? "bg-brand-600 text-white shadow-md ring-4 ring-brand-500/20"
                  : "bg-slate-100 hover:bg-slate-200/80 text-slate-700"
              }`}
            >
              <span
                className={`relative w-4 h-3 flex flex-col justify-between transition-transform duration-300 ${
                  mobileOpen ? "rotate-90" : "rotate-0"
                }`}
              >
                <span
                  className={`block h-[2px] w-full rounded-full bg-current transition-all duration-300 ease-out origin-center ${
                    mobileOpen ? "translate-y-[5px] rotate-45" : ""
                  }`}
                />
                <span
                  className={`block h-[2px] w-full rounded-full bg-current transition-all duration-200 ease-out origin-center ${
                    mobileOpen ? "opacity-0 scale-x-0" : "opacity-100 scale-x-100"
                  }`}
                />
                <span
                  className={`block h-[2px] w-full rounded-full bg-current transition-all duration-300 ease-out origin-center ${
                    mobileOpen ? "-translate-y-[5px] -rotate-45" : ""
                  }`}
                />
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Smooth Frosted Navy Backdrop */}
      <div
        onClick={() => setMobileOpen(false)}
        aria-hidden={!mobileOpen}
        className={`md:hidden fixed inset-0 top-12 z-40 bg-brand-950/50 backdrop-blur-sm transition-opacity duration-300 ease-out ${
          mobileOpen
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none"
        }`}
      />

      {/* Spring-Unfolding Floating Mobile Card (Origin Top-Right) */}
      <div
        aria-hidden={!mobileOpen}
        style={{
          transitionTimingFunction: mobileOpen
            ? "cubic-bezier(0.34, 1.32, 0.64, 1)"
            : "cubic-bezier(0.4, 0, 0.2, 1)",
        }}
        className={`md:hidden fixed inset-x-3 top-[56px] max-h-[calc(100vh-4.5rem)] overflow-y-auto z-50 rounded-3xl bg-white border border-slate-200/90 shadow-2xl p-3 space-y-1 transition-all duration-300 origin-top-right ${
          mobileOpen
            ? "opacity-100 scale-100 translate-y-0 translate-x-0 pointer-events-auto"
            : "opacity-0 scale-[0.88] -translate-y-4 translate-x-2 pointer-events-none"
        }`}
      >
        {isCoachOrAdmin && (
          <Link
            href="/dashboard"
            tabIndex={mobileOpen ? 0 : -1}
            onClick={() => setMobileOpen(false)}
            className="flex items-center justify-between px-3.5 py-3 rounded-2xl bg-brand-950 text-white text-base font-semibold shadow-sm mb-1 active:scale-[0.98] transition-transform"
          >
            <span className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-xl bg-brand-600 text-white flex items-center justify-center">
                <LayoutDashboard className="w-4 h-4" />
              </span>
              <span className="flex flex-col leading-tight">
                <span>Coach Hub</span>
                <span className="text-[11px] font-normal text-sky-200">
                  Lessons, travel dates &amp; clinics
                </span>
              </span>
            </span>
            <ChevronRight className="w-4 h-4 text-sky-300" />
          </Link>
        )}

        {MOBILE_NAV_LINKS.map((link, idx) => {
          const Icon = link.icon;
          const active =
            link.href === "/"
              ? pathname === "/"
              : pathname === link.href || pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              tabIndex={mobileOpen ? 0 : -1}
              onClick={() => setMobileOpen(false)}
              style={{
                transitionDelay: mobileOpen ? `${50 + idx * 40}ms` : "0ms",
              }}
              className={`flex items-center justify-between px-3.5 py-3 rounded-2xl text-base font-medium transition-all duration-300 ease-out active:scale-[0.98] ${
                mobileOpen
                  ? "opacity-100 translate-x-0"
                  : "opacity-0 translate-x-3"
              } ${
                active
                  ? "bg-brand-50 text-brand-700 font-semibold"
                  : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-3">
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    active
                      ? "bg-brand-600 text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                {link.label}
              </span>
              <ChevronRight
                className={`w-4 h-4 ${
                  active ? "text-brand-500" : "text-slate-300"
                }`}
              />
            </Link>
          );
        })}

        <div
          style={{
            transitionDelay: mobileOpen
              ? `${50 + MOBILE_NAV_LINKS.length * 40}ms`
              : "0ms",
          }}
          className={`pt-2 px-0.5 pb-0.5 transition-all duration-300 ease-out ${
            mobileOpen
              ? "opacity-100 translate-y-0"
              : "opacity-0 translate-y-2"
          }`}
        >
          <Link
            href="/book"
            tabIndex={mobileOpen ? 0 : -1}
            onClick={() => setMobileOpen(false)}
            className="flex items-center justify-center gap-2 w-full px-4 py-3.5 rounded-2xl bg-gradient-to-r from-brand-600 to-brand-700 hover:from-brand-700 hover:to-brand-800 text-white text-base font-semibold shadow-md active:scale-[0.98] transition-transform"
          >
            <CalendarCheck className="w-4 h-4" />
            Book a Lesson
          </Link>
        </div>
      </div>
    </>
  );
}
