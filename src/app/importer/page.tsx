"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { GymSource, ImportedListing } from "@/lib/types";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { authFetch } from "@/lib/authFetch";
import { isOwnerAdminEmail } from "@/lib/admin";

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export default function ImporterPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [sources, setSources] = useState<GymSource[]>([]);
  const [listings, setListings] = useState<ImportedListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);

  // Add New Gym URL Form
  const [gymName, setGymName] = useState("");
  const [city, setCity] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [autoPublish, setAutoPublish] = useState(true);
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function loadData() {
    setLoading(true);
    try {
      const res = await fetch("/api/importer");
      const data = await res.json();
      setSources(data.sources || []);
      setListings(data.listings || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setIsAdmin(true);
      setAuthChecked(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setIsAdmin(isOwnerAdminEmail(data.session?.user?.email));
      setAuthChecked(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setIsAdmin(isOwnerAdminEmail(session?.user?.email));
      setAuthChecked(true);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  async function handleAddSource(e: React.FormEvent) {
    e.preventDefault();
    if (!sourceUrl.trim()) return;
    setAdding(true);
    setFeedback(null);
    try {
      const res = await authFetch("/api/importer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gymName: gymName.trim() || undefined,
          city: city.trim() || undefined,
          sourceUrl: sourceUrl.trim(),
          autoPublish,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setFeedback(
          `Added ${data.source?.gymName || gymName || "source"} — ${
            data.summary || "synced successfully"
          }.`
        );
        setGymName("");
        setCity("");
        setSourceUrl("");
        await loadData();
      } else {
        setFeedback(data.error || "Could not add gym source.");
      }
    } finally {
      setAdding(false);
    }
  }

  async function handleSyncOne(sourceId: string) {
    setSyncingId(sourceId);
    setFeedback(null);
    try {
      const res = await authFetch("/api/importer/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceId }),
      });
      const data = await res.json();
      if (res.ok) {
        setSources(data.sources || []);
        setListings(data.listings || []);
        setFeedback(data.synced?.[0]?.summary || "Sync complete.");
      }
    } finally {
      setSyncingId(null);
    }
  }

  async function handleSyncAll() {
    setSyncingAll(true);
    setFeedback(null);
    try {
      const res = await authFetch("/api/importer/sync", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setSources(data.sources || []);
        setListings(data.listings || []);
        setFeedback(
          `Synced all ${data.sources?.length || 0} gym portals successfully.`
        );
      }
    } finally {
      setSyncingAll(false);
    }
  }

  async function handleRemoveSource(src: GymSource) {
    setFeedback(null);
    const res = await authFetch(
      `/api/importer?sourceId=${encodeURIComponent(src.id)}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (res.ok) {
      setSources(data.sources || []);
      setListings(data.listings || []);
      setFeedback(`Removed ${src.gymName} and its imported listings.`);
    }
  }

  async function handleToggleListing(item: ImportedListing) {
    const nextStatus = item.status === "published" ? "hidden" : "published";
    const res = await authFetch("/api/importer", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listingId: item.id, status: nextStatus }),
    });
    if (res.ok) {
      setListings((prev) =>
        prev.map((l) => (l.id === item.id ? { ...l, status: nextStatus } : l))
      );
    }
  }

  const publishedCount = listings.filter((l) => l.status === "published").length;

  if (!authChecked) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center text-sm text-slate-500">
        Verifying Admin access...
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20">
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-elevated p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-display font-extrabold text-2xl text-slate-900">
            Admin-Only Portal Importer
          </h1>
          <p className="text-sm text-slate-600">
            Only CheerSphere Admins can add, approve, or sync external gym
            booking portals. Gym owners can submit their portal link from their
            Account workspace.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link
              href="/account"
              className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
            >
              Sign In / Account
            </Link>
            <Link
              href="/browse"
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold"
            >
              Back to Explore
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
            Automated Gym Aggregator
          </p>
          <h1 className="font-display font-extrabold text-3xl text-slate-900 mt-1">
            Auto-Import Gym Listings
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Paste any gym&apos;s website (including plain-text pages like World
            Cup All Stars), Linktree, Acuity, iClassPro, Jackrabbit, or GoMotion
            URL. CheerSphere auto-detects the gym, city, and dated clinics,
            open gyms, and classes — and re-scans every night at 3 AM.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/browse?mode=external"
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            Preview Live Catalog ({publishedCount})
          </Link>
          <button
            type="button"
            onClick={handleSyncAll}
            disabled={syncingAll}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:bg-brand-400 text-white text-xs font-semibold shadow-sm"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${syncingAll ? "animate-spin" : ""}`}
            />
            {syncingAll ? "Syncing All..." : "Sync All Portals Now"}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="mb-6 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Add New Gym URL Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 mb-8">
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="w-4 h-4 text-brand-600" />
          <h2 className="font-display font-bold text-base text-slate-900">
            Add a Gym Website or Booking Portal
          </h2>
        </div>

        <form
          onSubmit={handleAddSource}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
        >
          <div className="lg:col-span-5">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Website, Linktree, or Portal URL *
            </label>
            <input
              type="text"
              required
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://www.worldcupallstars.com/freehold-nj or linktr.ee/..."
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm"
            />
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Gym Name <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={gymName}
              onChange={(e) => setGymName(e.target.value)}
              placeholder="Auto-detected from URL"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              City, State <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Auto-detected"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 text-sm"
            />
          </div>

          <div className="lg:col-span-2">
            <button
              type="submit"
              disabled={adding}
              className="w-full h-11 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:bg-brand-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              {adding ? "Importing..." : "Add & Sync"}
            </button>
          </div>
        </form>

        <label className="mt-3 inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={autoPublish}
            onChange={(e) => setAutoPublish(e.target.checked)}
            className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          Auto-publish synced listings immediately (uncheck to review first)
        </label>
      </div>

      {/* Connected Gym Sources */}
      <div className="mb-8">
        <h2 className="font-display font-bold text-lg text-slate-900 mb-4">
          Connected Gym Portals ({sources.length}) · Nightly Cron Active
        </h2>

        {loading ? (
          <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-sm text-slate-500">
            Loading sources...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {sources.map((src) => (
              <div
                key={src.id}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-brand-50 text-brand-700">
                      {src.platform}
                    </span>
                    <span className="text-[11px] text-emerald-700 font-semibold inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Synced {formatRelativeTime(src.lastSyncedAt)}
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-base text-slate-900">
                    {src.gymName}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {src.city}, {src.state} · {src.listingCount} listings
                  </p>
                  <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">
                    {src.lastSyncSummary}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <a
                    href={src.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-brand-600 truncate"
                  >
                    <Globe className="w-3.5 h-3.5 shrink-0" />
                    Source Portal
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSyncOne(src.id)}
                      disabled={syncingId === src.id}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-brand-50 text-xs font-semibold text-slate-700 hover:text-brand-700"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${
                          syncingId === src.id ? "animate-spin" : ""
                        }`}
                      />
                      Sync
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveSource(src)}
                      aria-label={`Remove ${src.gymName}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Imported Listings Moderation */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-slate-900">
            Imported Catalog Listings ({listings.length})
          </h2>
          <span className="text-xs text-slate-500">
            {publishedCount} live on Browse
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {listings.map((item) => (
            <div
              key={item.id}
              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      item.status === "published"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-700"
                    }`}
                  >
                    {item.status === "published" ? "Live" : "Hidden / Review"}
                  </span>
                  <span className="text-xs font-semibold text-brand-700">
                    {item.gymName}
                  </span>
                  <span className="text-xs text-slate-400">
                    · {item.offeringType} · {item.priceLabel}
                  </span>
                </div>
                <p className="font-semibold text-sm text-slate-900 mt-1">
                  {item.title}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleToggleListing(item)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border shrink-0 self-start sm:self-auto ${
                  item.status === "published"
                    ? "border-slate-200 text-slate-600 hover:bg-slate-100"
                    : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                }`}
              >
                {item.status === "published" ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    Hide
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    Publish
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
