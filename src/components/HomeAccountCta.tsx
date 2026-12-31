"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, UserPlus } from "lucide-react";
import { Reveal } from "@/components/Reveal";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export function HomeAccountCta() {
  const [authState, setAuthState] = useState<
    "checking" | "signed_out" | "signed_in"
  >("checking");

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setAuthState("signed_out");
      return;
    }

    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) {
        setAuthState(data.session?.user ? "signed_in" : "signed_out");
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthState(session?.user ? "signed_in" : "signed_out");
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  if (authState !== "signed_out") {
    return null;
  }

  return (
    <section className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-10 sm:py-14">
      <Reveal>
        <div className="bg-gradient-to-br from-brand-50 to-white rounded-3xl border border-brand-200/80 p-6 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
              Built for Everyone in Cheer
            </p>
            <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 mt-1">
              Create a free Parent, Coach, or Gym account
            </h2>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Parents save athlete profiles and bookings. Coaches manage open
              lesson slots anywhere. Gyms sync their catalog and rent out open
              spring floor space.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/account"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm"
            >
              <UserPlus className="w-4 h-4" />
              Create Free Account
            </Link>
            <Link
              href="/browse?view=map"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-sm font-semibold"
            >
              Open Map View
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
