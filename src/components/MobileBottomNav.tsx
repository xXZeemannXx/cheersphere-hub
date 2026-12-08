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
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-2px_12px_rgba(15,23,42,0.05)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-12 px-1">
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
                className="flex flex-col items-center justify-center gap-0.5"
              >
                <span className="px-3 py-1 rounded-full bg-brand-600 text-white shadow-xs flex items-center justify-center active:scale-95 transition-transform">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-[9px] leading-none font-bold text-brand-700">
                  {tab.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? "text-brand-600" : "text-slate-500"
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? "stroke-[2.4]" : ""}`} />
              <span
                className={`text-[9px] leading-none ${
                  active ? "font-bold" : "font-medium"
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
