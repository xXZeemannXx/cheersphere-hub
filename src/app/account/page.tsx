"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Bell,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Globe,
  Lock,
  LogOut,
  Mail,
  Plus,
  ShieldCheck,
  User,
  UserCheck,
  ArrowRight,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { authFetch } from "@/lib/authFetch";
import { getLinkedCoachIdForEmail, isOwnerAdminEmail } from "@/lib/admin";
import { CoachOnboardingWizard } from "@/components/CoachOnboardingWizard";
import { AddToHomeScreenButton } from "@/components/AddToHomeScreenButton";
import { PushNotificationToggle } from "@/components/PushNotificationToggle";
import { Booking } from "@/lib/types";
import { formatTime12h } from "@/lib/availability";

type AccountRole = "parent" | "coach" | "gym";

interface LocalAccount {
  role: AccountRole;
  name: string;
  email: string;
  city: string;
  // Parent fields
  athleteName?: string;
  athleteAge?: string;
  // Coach fields
  specialties?: string;
  hourlyRate?: string;
  // Gym fields
  gymName?: string;
  portalUrl?: string;
}

const STORAGE_KEY = "cheersphere_account_v1";

function AccountPortalInner() {
  const searchParams = useSearchParams();
  const initialRole = (searchParams.get("role") as AccountRole) || "parent";
  const initialMode = searchParams.get("mode") === "login" ? "login" : "signup";

  const [authChecking, setAuthChecking] = useState(true);
  const [account, setAccount] = useState<LocalAccount | null>(null);
  const [mode, setMode] = useState<"signup" | "login" | "forgot">(initialMode);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [role, setRole] = useState<AccountRole>(
    ["parent", "coach", "gym"].includes(initialRole) ? initialRole : "parent"
  );

  // Auth form fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("");
  const [extra, setExtra] = useState("");
  useEffect(() => {
    setExtra("");
  }, [role]);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  // Gym Portal Approval Request (when signed in as Gym Owner)
  const [portalSubmitUrl, setPortalSubmitUrl] = useState("");
  const [portalSubmitting, setPortalSubmitting] = useState(false);
  const [portalSubmittedMsg, setPortalSubmittedMsg] = useState<string | null>(
    null
  );

  // Gym Floor Rental quick-list form (when signed in as Gym Owner)
  const [rentalTitle, setRentalTitle] = useState("Full 9-Panel Spring Floor Rental");
  const [rentalDuration, setRentalDuration] = useState("60 min");
  const [rentalPrice, setRentalPrice] = useState("150");
  const [rentalUrl, setRentalUrl] = useState("");
  const [rentalSaved, setRentalSaved] = useState<string | null>(null);
  const [savingRental, setSavingRental] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) setAccount(JSON.parse(raw) as LocalAccount);
      } catch {
        // ignore
      }
      setAuthChecking(false);
      return;
    }

    async function hydrateUser(user: {
      id: string;
      email?: string;
      user_metadata?: Record<string, string>;
    } | null) {
      if (!user) {
        setAccount(null);
        return;
      }
      const meta = user.user_metadata || {};
      let profileRole = (meta.role as AccountRole) || "parent";
      let profileName =
        meta.full_name ||
        (user.email ? user.email.split("@")[0].replace(/[._-]/g, " ") : "Member");
      let profileCity = meta.city || "United States";
      let profileGym = meta.gym_name || "";

      try {
        const { data: prof } = await supabase!
          .from("profiles")
          .select("full_name, role, city, gym_name")
          .eq("id", user.id)
          .maybeSingle();
        if (prof) {
          if (prof.full_name) profileName = prof.full_name;
          if (prof.role === "parent" || prof.role === "coach" || prof.role === "gym") {
            profileRole = prof.role;
          }
          if (prof.city) profileCity = prof.city;
          if (prof.gym_name) profileGym = prof.gym_name;
        }
      } catch {
        // Fallback to user_metadata
      }

      setAccount({
        role: profileRole,
        name: profileName,
        email: user.email || "",
        city: profileCity,
        gymName: profileGym || undefined,
      });
    }

    supabase.auth.getSession().then(async ({ data }) => {
      await hydrateUser(data.session?.user ?? null);
      setAuthChecking(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setIsPasswordRecovery(true);
      }
      hydrateUser(session?.user ?? null);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const [myBookings, setMyBookings] = useState<Booking[]>([]);

  useEffect(() => {
    if (!account?.email) {
      setMyBookings([]);
      return;
    }
    authFetch("/api/bookings")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.bookings)) {
          setMyBookings(data.bookings);
        }
      })
      .catch(() => {});
  }, [account?.email]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setAuthError(null);
    setAuthInfo(null);
    setAuthLoading(true);

    const supabase = getSupabaseBrowserClient();

    try {
      if (supabase) {
        if (mode === "forgot") {
          const { error } = await supabase.auth.resetPasswordForEmail(
            email.trim(),
            {
              redirectTo: `${window.location.origin}/account?reset=1`,
            }
          );
          if (error) {
            setAuthError(error.message);
            return;
          }
          setAuthInfo(
            `Password reset link sent to ${email.trim()}! Check your inbox and follow the link to choose a new password.`
          );
          setMode("login");
          return;
        }

        if (mode === "signup") {
          const fullName =
            name.trim() || email.split("@")[0].replace(/[._-]/g, " ");
          const { data, error } = await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              emailRedirectTo: `${window.location.origin}/account`,
              data: {
                full_name: fullName,
                role,
                city: city.trim() || "United States",
                gym_name: role === "gym" ? fullName : "",
              },
            },
          });

          if (error) {
            setAuthError(error.message);
            return;
          }

          if (role === "coach" || role === "gym") {
            fetch("/api/join", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: role,
                name: fullName,
                email: email.trim(),
                city: city.trim() || "United States",
                gymOrUrl: extra.trim(),
                details: `Created Supabase ${role} account`,
              }),
            }).catch(() => {});
          }

          if (!data.session) {
            setAuthInfo(
              `Account created! Check ${email.trim()} for an email from "Supabase Auth" (Confirm your email address). If you don't see it within a minute, check your Spam/Junk folder — click the link inside, then sign in below.`
            );
            setMode("login");
            setPassword("");
            return;
          }
        } else {
          const { error } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
          if (error) {
            setAuthError(error.message);
            return;
          }
        }
        return;
      }

      // Local fallback when Supabase env vars are not set
      const nextAccount: LocalAccount = {
        role,
        name:
          name.trim() ||
          email.split("@")[0].replace(/[._-]/g, " "),
        email: email.trim(),
        city: city.trim() || "United States",
        ...(role === "parent" ? { athleteName: extra.trim() } : {}),
        ...(role === "coach" ? { specialties: extra.trim() } : {}),
        ...(role === "gym" ? { gymName: name.trim(), portalUrl: extra.trim() } : {}),
      };

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nextAccount));
      } catch {
        // ignore
      }
      setAccount(nextAccount);

      if (role === "coach" || role === "gym") {
        fetch("/api/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: role,
            name: nextAccount.name,
            email: nextAccount.email,
            city: nextAccount.city,
            gymOrUrl: extra.trim(),
            details: `Created ${role} account`,
          }),
        }).catch(() => {});
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleUpdateRecoveredPassword(e: React.FormEvent) {
    e.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase || newPassword.length < 6) return;
    setUpdatingPassword(true);
    setAuthError(null);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        setAuthError(error.message);
        return;
      }
      setIsPasswordRecovery(false);
      setNewPassword("");
      setAuthInfo("Your password has been updated!");
    } finally {
      setUpdatingPassword(false);
    }
  }

  async function handleSignOut() {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setAccount(null);
  }

  async function handleSubmitGymPortalForApproval(e: React.FormEvent) {
    e.preventDefault();
    if (!account || !portalSubmitUrl.trim()) return;
    setPortalSubmitting(true);
    setPortalSubmittedMsg(null);
    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "gym",
          name: account.gymName || account.name,
          email: account.email,
          city: account.city,
          gymOrUrl: portalSubmitUrl.trim(),
          details:
            "Gym Owner submitted booking portal URL for Admin verification & approval before publishing.",
        }),
      });
      if (res.ok) {
        setPortalSubmittedMsg(
          "Submitted for Admin review! Our team will verify your portal link and activate your live gym sync shortly."
        );
        setPortalSubmitUrl("");
      }
    } finally {
      setPortalSubmitting(false);
    }
  }

  async function handlePublishRental(e: React.FormEvent) {
    e.preventDefault();
    if (!account) return;
    setSavingRental(true);
    setRentalSaved(null);
    try {
      const res = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "gym",
          name: account.gymName || account.name,
          email: account.email,
          city: account.city || "United States",
          state: "US",
          gymOrUrl:
            rentalUrl.trim() ||
            account.portalUrl ||
            "https://www.cheersphere.net/gyms",
          details: `Floor Rental Submission: ${rentalTitle.trim()} · ${rentalDuration} · $${rentalPrice}`,
        }),
      });
      if (res.ok) {
        setRentalSaved(
          `Submitted "${rentalTitle}" (${rentalDuration} · $${rentalPrice}) for quick admin review — it will appear in Gym Rentals once approved.`
        );
      } else {
        setRentalSaved(
          "Could not submit rental listing right now. Please try again."
        );
      }
    } catch {
      setRentalSaved(
        "Network error submitting rental listing. Please try again."
      );
    } finally {
      setSavingRental(false);
    }
  }

  if (authChecking) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center text-sm text-slate-500">
        Loading your account...
      </div>
    );
  }

  // PASSWORD RECOVERY SCREEN (after clicking Supabase reset email link)
  if (isPasswordRecovery) {
    return (
      <div className="max-w-md mx-auto px-6 sm:px-8 py-14">
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-card p-6 sm:p-8 space-y-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
              Account Security
            </p>
            <h1 className="font-display font-extrabold text-2xl text-slate-900 mt-1">
              Set a New Password
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Choose a new password (at least 6 characters) for your CheerSphere
              account.
            </p>
          </div>
          {authError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {authError}
            </div>
          )}
          <form onSubmit={handleUpdateRecoveredPassword} className="space-y-4">
            <div>
              <label
                htmlFor="account-new-password"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                New Password
              </label>
              <input
                id="account-new-password"
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm placeholder:text-slate-500"
              />
            </div>
            <button
              type="submit"
              disabled={updatingPassword}
              className="w-full h-11 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-sm disabled:opacity-60"
            >
              {updatingPassword ? "Updating..." : "Save New Password"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // SIGNED-IN ROLE WORKSPACE
  if (account) {
    const isAdmin = isOwnerAdminEmail(account.email);
    const linkedCoachId = getLinkedCoachIdForEmail(account.email);

    return (
      <div className="max-w-4xl mx-auto px-6 sm:px-8 py-10 space-y-6">
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-bold uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {linkedCoachId
                    ? "Owner / Admin · Founding Coach"
                    : "Owner / Admin Account"}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-50 text-brand-700 text-xs font-bold uppercase tracking-wider">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {account.role === "parent"
                    ? "Parent / Athlete Account"
                    : account.role === "coach"
                    ? "Coach Account"
                    : "Gym Owner Account"}
                </span>
              )}
            </div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 mt-2">
              Welcome, {account.name}
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              {account.email} · {account.city}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <AddToHomeScreenButton compact />
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>

        {/* PWA WEB PUSH ALERTS (all signed-in accounts) */}
        <PushNotificationToggle
          audience={
            account.role === "coach"
              ? "coach"
              : account.role === "parent"
              ? "parent"
              : "account"
          }
        />

        {/* OWNER / ADMIN OPERATIONS PANEL */}
        {isAdmin && (
          <div className="bg-gradient-to-br from-brand-900 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-elevated flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                CheerSphere Platform Ownership
              </p>
              <h2 className="font-display font-extrabold text-xl sm:text-2xl">
                {linkedCoachId
                  ? "Admin Hub & Your Coach Toolkit"
                  : "CheerSphere Admin & Operations Hub"}
              </h2>
              <p className="text-sm text-slate-300 max-w-xl">
                {linkedCoachId
                  ? "Manage platform-wide gyms, signups, and bookings in Admin View — and switch to Coach View anytime to edit your schedule, photos, and payments."
                  : "Manage connected gym portals, review new coach/gym signups, and monitor all platform bookings."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-brand-900 hover:bg-sky-50 text-sm font-bold shadow-sm"
              >
                <ShieldCheck className="w-4 h-4 text-brand-600" />
                Open Admin Hub
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/dashboard?view=coach"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-semibold border border-brand-400/40"
              >
                <UserCheck className="w-4 h-4" />
                Open Coach Hub
              </Link>
              <Link
                href="/importer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-semibold border border-white/20"
              >
                <Globe className="w-4 h-4" />
                Auto-Importer
              </Link>
            </div>
          </div>
        )}

        {/* PARENT VIEW */}
        {account.role === "parent" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 space-y-3">
              <h2 className="font-display font-bold text-lg text-slate-900">
                Find Nearby Coaches &amp; Classes
              </h2>
              <p className="text-sm text-slate-600">
                Browse private coaches (no booking fees for parents — pay online
                where available or directly to your coach) and local gym classes
                on List or Map view.
              </p>
              <Link
                href="/browse?view=map"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
              >
                Explore Near Me
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-lg text-slate-900">
                  My Reservations ({myBookings.length})
                </h2>
                {myBookings.some(
                  (b) => b.status === "confirmed" && b.rescheduledFrom
                ) && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                    <Bell className="w-3 h-3" />
                    Time Updated
                  </span>
                )}
              </div>

              {myBookings.length === 0 ? (
                <p className="text-sm text-slate-600">
                  No reservations linked to {account.email} yet — or look up any
                  confirmation code below.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {myBookings.slice(0, 6).map((b) => (
                    <Link
                      key={b.id}
                      href={`/booking/${b.id}`}
                      className="block rounded-xl border border-slate-200/90 hover:border-brand-300 bg-slate-50/70 hover:bg-brand-50/40 p-3 transition-colors space-y-1.5"
                    >
                      {b.status === "confirmed" && b.rescheduledFrom && (
                        <div className="rounded-lg bg-amber-50 border border-amber-300 px-2.5 py-1.5 text-[11px] font-semibold text-amber-950 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                          <span>
                            Updated by {b.coachName}: moved from{" "}
                            <span className="line-through">
                              {formatTime12h(b.rescheduledFrom.startTime)}
                            </span>{" "}
                            → <strong>{formatTime12h(b.startTime)} ET</strong>
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {b.serviceTitle} · {b.coachName}
                        </p>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0 ${
                            b.status === "cancelled"
                              ? "bg-red-50 text-red-700"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        {b.date} · {formatTime12h(b.startTime)} –{" "}
                        {formatTime12h(b.endTime)} ET · {b.locationName}
                      </p>
                      {(Boolean(b.creditAppliedCents) ||
                        Boolean(b.creditIssuedCents)) && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {Boolean(b.creditAppliedCents) && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                              Credit applied -$
                              {Number.isInteger(
                                (b.creditAppliedCents || 0) / 100
                              )
                                ? (b.creditAppliedCents || 0) / 100
                                : ((b.creditAppliedCents || 0) / 100).toFixed(
                                    2
                                  )}
                            </span>
                          )}
                          {Boolean(b.creditIssuedCents) && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              +$
                              {Number.isInteger(
                                (b.creditIssuedCents || 0) / 100
                              )
                                ? (b.creditIssuedCents || 0) / 100
                                : ((b.creditIssuedCents || 0) / 100).toFixed(2)}
                              {" "}credit issued
                            </span>
                          )}
                        </div>
                      )}
                    </Link>
                  ))}
                </div>
              )}

              <Link
                href="/bookings"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold"
              >
                Look Up Confirmation Code
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        )}

        {/* COACH VIEW */}
        {account.role === "coach" && (
          <div className="space-y-6">
            {!linkedCoachId && (
              <CoachOnboardingWizard
                name={account.name}
                email={account.email}
                defaultCity={account.city}
              />
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {!isAdmin && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 space-y-3">
                  <h2 className="font-display font-bold text-lg text-slate-900">
                    Coach Schedule &amp; Bookings
                  </h2>
                  <p className="text-sm text-slate-600">
                    View upcoming athlete reservations, set custom prices per
                    lesson, and manage your weekly schedule in Coach Hub.
                  </p>
                  <Link
                    href="/dashboard?view=coach"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
                  >
                    <CalendarCheck className="w-4 h-4" />
                    Open Coach Hub
                  </Link>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 space-y-3">
                <h2 className="font-display font-bold text-lg text-slate-900">
                  Explore Gyms to Coach At
                </h2>
                <p className="text-sm text-slate-600">
                  Find partner gyms and open spring floor space to coach your
                  private lessons, or share gym rental listings with high school
                  and college teams looking for floor space.
                </p>
                <Link
                  href="/gyms"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold"
                >
                  Explore Gyms &amp; Floor Space
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* GYM OWNER VIEW — PORTAL APPROVAL REQUEST + RENT OUT SPACE */}
        {account.role === "gym" && (
          <div className="space-y-6">
            {/* Submit Booking Portal URL for Admin Verification */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 sm:p-8">
              <div className="flex items-center gap-2 mb-1">
                <Globe className="w-5 h-5 text-brand-600" />
                <h2 className="font-display font-bold text-xl text-slate-900">
                  Connect Your Gym Booking Portal (Admin Verified)
                </h2>
              </div>
              <p className="text-sm text-slate-600 mb-4">
                Enter your Acuity, iClassPro, Jackrabbit, or GoMotion link
                below. It will be sent to the CheerSphere Admin team to verify
                your link is formatted properly before going live on Explore.
              </p>

              {portalSubmittedMsg && (
                <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-sm text-emerald-900 font-medium">
                  {portalSubmittedMsg}
                </div>
              )}

              <form
                onSubmit={handleSubmitGymPortalForApproval}
                className="flex flex-col sm:flex-row gap-3"
              >
                <label htmlFor="account-portal-url" className="sr-only">
                  Gym booking portal URL
                </label>
                <input
                  id="account-portal-url"
                  type="url"
                  required
                  value={portalSubmitUrl}
                  onChange={(e) => setPortalSubmitUrl(e.target.value)}
                  placeholder="https://app.acuityscheduling.com/... or https://portal.iclasspro.com/..."
                  className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm placeholder:text-slate-500"
                />
                <button
                  type="submit"
                  disabled={portalSubmitting}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm shrink-0 disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {portalSubmitting ? "Submitting..." : "Submit for Admin Approval"}
                </button>
              </form>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 sm:p-8">
              <div className="flex items-center gap-2 mb-1">
                <Building2 className="w-5 h-5 text-brand-600" />
                <h2 className="font-display font-bold text-xl text-slate-900">
                  Rent Out Your Gym Floor Space
                </h2>
              </div>
              <p className="text-sm text-slate-600 mb-5">
                List open spring floor, tumble track, or stunt bay rental hours
                so coaches, teams, and athletes can book your facility.
              </p>

              {rentalSaved && (
                <div className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-sm text-emerald-900 flex items-center justify-between gap-2">
                  <span>{rentalSaved}</span>
                  <Link
                    href="/browse?type=Gym%20Rental"
                    className="font-bold text-emerald-800 underline shrink-0"
                  >
                    View Live →
                  </Link>
                </div>
              )}

              <form
                onSubmit={handlePublishRental}
                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <div>
                  <label
                    htmlFor="account-rental-title"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Space Title *
                  </label>
                  <input
                    id="account-rental-title"
                    type="text"
                    required
                    value={rentalTitle}
                    onChange={(e) => setRentalTitle(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="account-rental-duration"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Duration
                    </label>
                    <input
                      id="account-rental-duration"
                      type="text"
                      value={rentalDuration}
                      onChange={(e) => setRentalDuration(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="account-rental-price"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Rate ($ USD)
                    </label>
                    <input
                      id="account-rental-price"
                      type="number"
                      value={rentalPrice}
                      onChange={(e) => setRentalPrice(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="account-rental-url"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Booking / Rental Portal URL (Acuity, iClassPro, or Gym Site)
                  </label>
                  <input
                    id="account-rental-url"
                    type="text"
                    value={rentalUrl}
                    onChange={(e) => setRentalUrl(e.target.value)}
                    placeholder="https://app.acuityscheduling.com/..."
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm placeholder:text-slate-500"
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={savingRental}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    {savingRental ? "Publishing..." : "Publish Floor Rental"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // SIGN UP / LOG IN VIEW (3 ROLES: PARENT, COACH, GYM)
  return (
    <div className="max-w-xl mx-auto px-6 sm:px-8 py-12">
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-card p-6 sm:p-10">
        <div className="flex items-center justify-between gap-2 mb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
              Free CheerSphere Account
            </p>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 mt-1">
              {mode === "signup"
                ? "Join CheerSphere"
                : mode === "forgot"
                ? "Reset Password"
                : "Welcome Back"}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => {
              setAuthError(null);
              setAuthInfo(null);
              setMode(mode === "signup" ? "login" : "signup");
            }}
            className="text-xs font-semibold text-brand-600 hover:underline shrink-0"
          >
            {mode === "signup" ? "Log in instead" : "Create account"}
          </button>
        </div>

        {/* Role Selector (Signup only) */}
        {mode === "signup" && (
          <div className="grid grid-cols-3 gap-2 mb-6">
            {[
              { id: "parent" as const, label: "Parent / Athlete", icon: User },
              { id: "coach" as const, label: "Coach", icon: UserCheck },
              { id: "gym" as const, label: "Gym Owner", icon: Building2 },
            ].map((item) => {
              const Icon = item.icon;
              const active = role === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRole(item.id)}
                  className={`p-3 rounded-2xl border-2 text-center transition-all flex flex-col items-center gap-1.5 ${
                    active
                      ? "border-brand-600 bg-brand-50 text-brand-800 shadow-sm"
                      : "border-slate-200 hover:border-brand-300 text-slate-600"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-xs font-bold leading-tight">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <form onSubmit={handleAuthSubmit} className="space-y-4">
          {authError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}
          {authInfo && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800 flex items-start gap-2">
              <Mail className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authInfo}</span>
            </div>
          )}

          {mode === "signup" && (
            <div>
              <label
                htmlFor="account-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {role === "gym" ? "Gym Name *" : "Full Name *"}
              </label>
              <input
                id="account-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  role === "gym"
                    ? "e.g. Summit All Stars"
                    : role === "coach"
                    ? "e.g. Coach Jordan Lee"
                    : "e.g. Sarah Taylor"
                }
                className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm placeholder:text-slate-500"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="account-email"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Email Address *
            </label>
            <input
              id="account-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm placeholder:text-slate-500"
            />
          </div>

          {mode !== "forgot" && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="account-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Password *
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError(null);
                      setAuthInfo(null);
                      setMode("forgot");
                    }}
                    className="text-xs font-semibold text-brand-600 hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="account-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === "signup"
                      ? "Create a password (min 6 characters)"
                      : "Enter your password"
                  }
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm placeholder:text-slate-500"
                />
              </div>
            </div>
          )}

          {mode === "signup" && (
            <>
              <div>
                <label
                  htmlFor="account-city"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  City &amp; State
                </label>
                <input
                  id="account-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Dallas, TX or Freehold, NJ"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm placeholder:text-slate-500"
                />
              </div>

              {role === "parent" && (
                <div>
                  <label
                    htmlFor="account-extra"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Athlete Name &amp; Level (Optional)
                  </label>
                  <input
                    id="account-extra"
                    type="text"
                    value={extra}
                    onChange={(e) => setExtra(e.target.value)}
                    placeholder="e.g. Emma, Level 4 Flyer"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm placeholder:text-slate-500"
                  />
                </div>
              )}
            </>
          )}

          <button
            type="submit"
            disabled={authLoading}
            className="w-full h-12 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-sm mt-2 disabled:opacity-60"
          >
            {authLoading
              ? mode === "signup"
                ? "Creating Account..."
                : mode === "forgot"
                ? "Sending Reset Link..."
                : "Signing In..."
              : mode === "signup"
              ? `Create Free ${
                  role === "parent"
                    ? "Parent"
                    : role === "coach"
                    ? "Coach"
                    : "Gym"
                } Account`
              : mode === "forgot"
              ? "Send Password Reset Link"
              : "Sign In"}
          </button>

          {mode === "forgot" && (
            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => setMode("login")}
                className="text-xs font-semibold text-slate-500 hover:text-brand-600"
              >
                ← Back to Sign In
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-sm text-slate-500">
          Loading account...
        </div>
      }
    >
      <AccountPortalInner />
    </Suspense>
  );
}
