"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Building2,
  CalendarCheck,
  Compass,
  Home,
  LayoutDashboard,
  User,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { getLinkedCoachIdForEmail, isOwnerAdminEmail } from "@/lib/admin";

export function MobileBottomNav() {
  const pathname = usePathname();
  const [isCoachOrAdmin, setIsCoachOrAdmin] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    function checkUser(user: {
      email?: string;
      user_metadata?: Record<string, string>;
    } | null) {
      if (!user) {
        setIsCoachOrAdmin(false);
        return;
      }
      setIsCoachOrAdmin(
        user.user_metadata?.role === "coach" ||
          isOwnerAdminEmail(user.email) ||
          Boolean(getLinkedCoachIdForEmail(user.email))
      );
    }

    supabase.auth.getSession().then(({ data }) => {
      checkUser(data.session?.user ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      checkUser(session?.user ?? null);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  // Hide bottom tab bar on /book so the sticky booking action bar owns the thumb zone
  if (pathname.startsWith("/book") && !pathname.startsWith("/bookings")) {
    return null;
  }

  const tabs = [
    { href: "/", label: "Home", icon: Home },
    { href: "/browse", label: "Explore", icon: Compass },
    { href: "/book", label: "Book", icon: CalendarCheck, primary: true },
    { href: "/gyms", label: "Gyms", icon: Building2 },
    isCoachOrAdmin
      ? { href: "/dashboard", label: "Coach Hub", icon: LayoutDashboard }
      : { href: "/account", label: "Account", icon: User },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 shadow-[0_-3px_14px_rgba(15,23,42,0.07)]"
    >
      <div className="grid grid-cols-5 divide-x divide-slate-200/80">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active =
            tab.href === "/"
              ? pathname === "/"
              : pathname.startsWith(tab.href);

          if (tab.primary) {
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className="flex flex-col items-center justify-start gap-1 pt-2 pb-[max(env(safe-area-inset-bottom),10px)] pwa-tile-safe bg-brand-50/40 active:bg-brand-100/70 transition-colors"
              >
                <span className="px-3.5 py-1.5 rounded-xl bg-brand-600 text-white shadow-xs flex items-center justify-center active:scale-95 transition-transform">
                  <Icon className="w-[20px] h-[20px]" />
                </span>
                <span className="text-[11px] leading-none font-bold text-brand-700">
                  {tab.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`relative flex flex-col items-center justify-start gap-1.5 pt-2.5 pb-[max(env(safe-area-inset-bottom),10px)] pwa-tile-safe transition-colors active:bg-slate-100 ${
                active
                  ? "bg-brand-50/75 text-brand-700"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {active && (
                <span className="absolute top-0 inset-x-0 h-0.5 bg-brand-600" />
              )}
              <Icon
                className={`w-[21px] h-[21px] ${active ? "stroke-[2.4]" : "stroke-[1.9]"}`}
              />
              <span
                className={`text-[11px] leading-none ${
                  active ? "font-bold" : "font-semibold"
                }`}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
