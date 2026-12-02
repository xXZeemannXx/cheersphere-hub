"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  MapPin,
  Sparkles,
  Tag,
} from "lucide-react";
import { LOCATIONS, SKILL_CATEGORIES, SKILL_SUBCATEGORIES } from "@/lib/data";
import { authFetch } from "@/lib/authFetch";
import { GymLocation, Service, SkillCategory } from "@/lib/types";

interface CoachOnboardingWizardProps {
  name: string;
  email: string;
  defaultCity?: string;
}

export function CoachOnboardingWizard({
  name,
  email,
  defaultCity = "",
}: CoachOnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [dismissed, setDismissed] = useState(false);
  const [publishedCoachSlug, setPublishedCoachSlug] = useState<string | null>(
    null
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [locations, setLocations] = useState<GymLocation[]>(LOCATIONS);

  // Step 1: Photo & Bio
  const [photoUrl, setPhotoUrl] = useState("");
  const [headline, setHeadline] = useState(
    "Private Cheerleading & Skill Progression Coach"
  );
  const [bio, setBio] = useState("");
  const [instagram, setInstagram] = useState("");

  // Step 2: Home Gym & City
  const [city, setCity] = useState(defaultCity.split(",")[0]?.trim() || "");
  const [stateCode, setStateCode] = useState(
    defaultCity.split(",")[1]?.trim().slice(0, 2).toUpperCase() || "NJ"
  );
  const [homeGymId, setHomeGymId] = useState<string>(LOCATIONS[0].id);
  const [customGymName, setCustomGymName] = useState("");
  const [customGymAddress, setCustomGymAddress] = useState("");

  // Step 3: First Lesson & Price
  const [category, setCategory] = useState<SkillCategory>("Tumbling");
  const [subcategory, setSubcategory] = useState<string>("Level 4");
  const [lessonTitle, setLessonTitle] = useState("1-on-1 Tumbling Private");
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [priceDollars, setPriceDollars] = useState<string>("");
  const [externalBookingUrl, setExternalBookingUrl] = useState<string>("");

  useEffect(() => {
    fetch("/api/locations")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.locations) && data.locations.length > 0) {
          setLocations(data.locations);
        }
      })
      .catch(() => {});
  }, []);

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const minDim = Math.min(img.width, img.height);
          const sx = (img.width - minDim) / 2;
          const sy = Math.max(0, (img.height - minDim) * 0.2);
          ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
          setPhotoUrl(canvas.toDataURL("image/jpeg", 0.85));
        }
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  }

  async function handleFinish() {
    const parsedPrice = Number(priceDollars);
    if (!priceDollars.trim() || Number.isNaN(parsedPrice) || parsedPrice < 5) {
      setErrorMsg("Please enter a lesson price (at least $5) before publishing — price cannot be left blank.");
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      let resolvedGymId = homeGymId;

      if (homeGymId === "__custom__" && customGymName.trim()) {
        const locRes = await authFetch("/api/locations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: customGymName.trim(),
            streetAddress: customGymAddress.trim() || "Rented Training Space",
            city: city.trim() || "United States",
            state: stateCode.trim().toUpperCase() || "US",
          }),
        });
        const locData = await locRes.json();
        if (locRes.ok && locData.location?.id) {
          resolvedGymId = locData.location.id;
        }
      }

      const svcId = `svc_${Date.now().toString(36)}`;
      const firstLesson: Service = {
        id: svcId,
        slug: svcId,
        coachId: "",
        title: lessonTitle.trim() || `${category} Private Lesson`,
        category,
        subcategory: subcategory || undefined,
        shortDescription: `1-on-1 ${category.toLowerCase()} (${subcategory || "All Levels"}) with ${name}.`,
        description:
          bio.trim() ||
          `Private ${category.toLowerCase()} training customized for each athlete.`,
        highlights: [
          `${category}${subcategory ? ` · ${subcategory}` : ""}`,
          "Direct-to-coach payment (Venmo, Zelle, or Cash)",
          "Personalized 1-on-1 skill progressions",
        ],
        level: "All Levels",
        ageRange: "Ages 6–22",
        locationIds: [resolvedGymId],
        options: [
          {
            id: `${svcId}_opt1`,
            durationMinutes,
            priceCents: Math.round(parsedPrice * 100),
            label: `${durationMinutes}-Minute Private`,
            popular: true,
          },
        ],
      };

      const res = await authFetch("/api/coaches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          photoUrl: photoUrl || undefined,
          headline: headline.trim(),
          bio:
            bio.trim() ||
            `Certified cheer coach specializing in ${category} based in ${city || "your area"}.`,
          instagram: instagram.trim() || undefined,
          externalBookingUrl: externalBookingUrl.trim() || undefined,
          city: city.trim() || "United States",
          state: stateCode.trim().toUpperCase() || "US",
          homeGymId: resolvedGymId,
          locationIds: [resolvedGymId],
          specialties: [category, subcategory].filter(Boolean),
          customServices: [firstLesson],
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not publish coach profile.");
        return;
      }

      // Update service coachId to match the created coach id
      if (data.coach?.id) {
        firstLesson.coachId = data.coach.id;
        await authFetch("/api/coaches", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: data.coach.id,
            customServices: [firstLesson],
          }),
        });
        setPublishedCoachSlug(data.coach.slug);
      }
    } catch {
      setErrorMsg("Something went wrong saving your coach profile.");
    } finally {
      setSaving(false);
    }
  }

  if (dismissed) return null;

  if (publishedCoachSlug) {
    return (
      <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white rounded-3xl p-6 sm:p-8 shadow-elevated space-y-4">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="w-7 h-7 text-emerald-200 shrink-0" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-100">
              Profile Published
            </p>
            <h2 className="font-display font-extrabold text-xl sm:text-2xl">
              You&apos;re Live on CheerSphere!
            </h2>
          </div>
        </div>
        <p className="text-sm text-emerald-50">
          Parents and athletes can now find your profile on /coaches and book
          your {lessonTitle} ({durationMinutes} min · ${priceDollars}). Add more
          lesson types, custom rates, and weekly hours anytime in your Coach Hub.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-emerald-900 font-bold text-sm shadow-sm"
          >
            Open My Coach Hub
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href={`/coaches/${publishedCoachSlug}`}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-800/60 hover:bg-emerald-800 text-white border border-emerald-400/40 font-semibold text-sm"
          >
            View My Public Profile
          </Link>
        </div>
      </div>
    );
  }

  const initials = name
    .split(/\s+/)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("")
    .slice(0, 2);

  return (
    <div className="bg-white rounded-3xl border border-brand-200 shadow-elevated overflow-hidden">
      {/* Header + Progress Pills */}
      <div className="bg-gradient-to-r from-brand-700 to-indigo-700 px-6 py-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-sky-200 inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Quick Coach Setup · Step {step} of 3
          </p>
          <h2 className="font-display font-extrabold text-lg sm:text-xl mt-0.5">
            {step === 1
              ? "Add your photo & coaching bio"
              : step === 2
              ? "Set your home gym & city"
              : "Set your first lesson & price"}
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          {[1, 2, 3].map((n) => (
            <span
              key={n}
              className={`h-2 rounded-full transition-all ${
                n === step
                  ? "w-8 bg-white"
                  : n < step
                  ? "w-4 bg-emerald-300"
                  : "w-4 bg-white/30"
              }`}
            />
          ))}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="ml-3 text-[11px] font-semibold text-sky-100 hover:text-white underline"
          >
            Skip
          </button>
        </div>
      </div>

      <div className="p-6 sm:p-7 space-y-5">
        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
            {errorMsg}
          </div>
        )}

        {/* STEP 1: INSTAGRAM-STYLE PHOTO & BIO */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-center gap-5">
              <label className="relative cursor-pointer group shrink-0">
                <div className="w-24 h-24 rounded-full overflow-hidden ring-4 ring-brand-100 bg-gradient-to-br from-brand-600 to-indigo-700 text-white font-display font-extrabold text-2xl flex items-center justify-center shadow-md">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    initials || "CS"
                  )}
                </div>
                <span className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-brand-600 text-white flex items-center justify-center ring-2 ring-white shadow group-hover:scale-105 transition-transform">
                  <Camera className="w-4 h-4" />
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>

              <div className="flex-1 w-full space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Coaching Headline
                  </label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g., Collegiate Coed Stunt & Level 6 Tumbling Coach"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Instagram Handle (optional)
                  </label>
                  <input
                    type="text"
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="@coachname"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Short Coaching Bio (Tell parents &amp; athletes your background)
              </label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="e.g., Former NCA Collegiate National Champion with 7+ years coaching coed stunting, all-girl group stunts, and Level 1–6 tumbling..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm"
              >
                Next: Home Gym
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: HOME GYM & LOCATION */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Morganville or Dallas"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  State
                </label>
                <input
                  type="text"
                  maxLength={2}
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value.toUpperCase())}
                  placeholder="NJ"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-brand-600" />
                Home Gym (Where you coach lessons)
              </label>
              <select
                value={homeGymId}
                onChange={(e) => setHomeGymId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.city}, {loc.state})
                  </option>
                ))}
                <option value="__custom__">
                  + My gym isn&apos;t listed (add custom / rented gym)...
                </option>
              </select>
            </div>

            {homeGymId === "__custom__" && (
              <div className="p-4 rounded-xl bg-brand-50/60 border border-brand-200 space-y-2.5">
                <input
                  type="text"
                  value={customGymName}
                  onChange={(e) => setCustomGymName(e.target.value)}
                  placeholder="Gym / Facility Name (e.g., Apex Gymnastics)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                />
                <input
                  type="text"
                  value={customGymAddress}
                  onChange={(e) => setCustomGymAddress(e.target.value)}
                  placeholder="Street Address (e.g., 245 Route 9 South)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                />
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm"
              >
                Next: First Lesson &amp; Price
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: FIRST LESSON & CUSTOM PRICE */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-brand-600" />
                  Skill Category
                </label>
                <select
                  value={category}
                  onChange={(e) => {
                    const nextCat = e.target.value as SkillCategory;
                    setCategory(nextCat);
                    setSubcategory(SKILL_SUBCATEGORIES[nextCat]?.[0] || "");
                    setLessonTitle(`1-on-1 ${nextCat} Private`);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {SKILL_CATEGORIES.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Level / Skill Focus
                </label>
                <select
                  value={subcategory}
                  onChange={(e) => setSubcategory(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="">All Levels</option>
                  {(SKILL_SUBCATEGORIES[category] || []).map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Lesson Title
              </label>
              <input
                type="text"
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Duration
                </label>
                <select
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {[30, 45, 60, 90].map((m) => (
                    <option key={m} value={m}>
                      {m} minutes
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Your Price (USD) *
                </label>
                <input
                  type="number"
                  min={5}
                  max={1000}
                  required
                  placeholder="e.g. 90"
                  value={priceDollars}
                  onChange={(e) => {
                    setErrorMsg(null);
                    setPriceDollars(e.target.value);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 space-y-1.5">
              <label className="block text-xs font-semibold text-slate-800">
                Already use Acuity, Calendly, or Square? (Optional)
              </label>
              <input
                type="url"
                value={externalBookingUrl}
                onChange={(e) => setExternalBookingUrl(e.target.value)}
                placeholder="https://app.acuityscheduling.com/... (leave blank to use CheerSphere's free booking calendar)"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
              <p className="text-[11px] text-slate-500">
                If you paste your existing booking link here, parents tapping
                &ldquo;Book&rdquo; on your CheerSphere profile will go straight
                to your link — no need to switch calendars!
              </p>
            </div>

            <p className="text-[11px] text-slate-500">
              You can add more lesson types with different prices (e.g.,
              Tumbling vs. Coed Stunting vs. Group Stunt / 2-Man) anytime inside
              your Coach Hub.
            </p>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleFinish}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving
                  ? "Publishing Profile..."
                  : "Finish & Publish Coach Profile"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
