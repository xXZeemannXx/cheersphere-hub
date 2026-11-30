"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LocateFixed, MapPin, Search, Sparkles } from "lucide-react";
import { SKILL_CATEGORIES } from "@/lib/data";

export function HeroSearch() {
  const router = useRouter();
  const [category, setCategory] = useState("");
  const [locationQuery, setLocationQuery] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (category) params.set("category", category);
    if (locationQuery.trim()) params.set("q", locationQuery.trim());
    const qs = params.toString();
    router.push(qs ? `/browse?${qs}` : "/browse");
  }

  function handleNearMe() {
    const params = new URLSearchParams({ view: "map" });
    if (category) params.set("category", category);
    router.push(`/browse?${params.toString()}`);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white/95 backdrop-blur-md p-2.5 rounded-2xl shadow-elevated border border-white/20 flex flex-col md:flex-row items-stretch md:items-center gap-2.5 max-w-3xl"
    >
      {/* Skill Select */}
      <div className="relative flex-1">
        <Sparkles className="w-4 h-4 text-brand-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <select
          aria-label="Training skill"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full py-3 pl-10 pr-4 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500 cursor-pointer"
        >
          <option value="">All Training Skills</option>
          {SKILL_CATEGORIES.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Nationwide City, State, or ZIP + Near Me GPS Button */}
      <div className="relative flex-1">
        <MapPin className="w-4 h-4 text-brand-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          aria-label="City, state, or ZIP"
          value={locationQuery}
          onChange={(e) => setLocationQuery(e.target.value)}
          placeholder="City, state, or ZIP (e.g. Frederick, MD)"
          className="w-full h-12 pl-10 pr-24 rounded-xl bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200/80 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
        <button
          type="button"
          onClick={handleNearMe}
          title="Open Map Near Me"
          className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-semibold transition-colors"
        >
          <LocateFixed className="w-3.5 h-3.5" />
          Near me
        </button>
      </div>

      {/* Submit */}
      <button
        type="submit"
        className="h-12 px-6 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors shrink-0"
      >
        <Search className="w-4 h-4" />
        Search
      </button>
    </form>
  );
}
