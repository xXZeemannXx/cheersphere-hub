"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Link2,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { GymSource, ImportedListing } from "@/lib/types";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { authFetch } from "@/lib/authFetch";
import { isOwnerAdminEmail } from "@/lib/admin";
import { HoldToConfirmButton } from "@/components/HoldToConfirmButton";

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
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
  const [sourceSearch, setSourceSearch] = useState("");

  // Inline Edit Source (including adding/removing extra links on an existing gym!)
  const [editingSourceId, setEditingSourceId] = useState<string | null>(null);
  const [editSourceForm, setEditSourceForm] = useState({
    gymName: "",
    city: "",
    state: "",
    address: "",
    sourceUrl: "",
    extraUrls: [] as string[],
  });
  const [newExtraUrl, setNewExtraUrl] = useState("");
  const [savingSource, setSavingSource] = useState(false);

  // Inline Edit Individual Listing
  const [editingListingId, setEditingListingId] = useState<string | null>(null);
  const [editListingForm, setEditListingForm] = useState({
    title: "",
    externalUrl: "",
    priceLabel: "",
    scheduleNote: "",
  });
  const [savingListing, setSavingListing] = useState(false);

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
      setIsAdmin(process.env.NODE_ENV !== "production");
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

  function startEditingSource(src: GymSource) {
    setEditingSourceId(src.id);
    setEditSourceForm({
      gymName: src.gymName,
      city: src.city,
      state: src.state,
      address: src.address || "",
      sourceUrl: src.sourceUrl,
      extraUrls: [...(src.extraUrls || [])],
    });
    setNewExtraUrl("");
  }

  async function handleSaveSource(sourceId: string) {
    setSavingSource(true);
    setFeedback(null);
    try {
      const pendingExtra = newExtraUrl.trim();
      const combinedExtras = [
        ...editSourceForm.extraUrls.map((u) => u.trim()).filter(Boolean),
        ...(pendingExtra ? [pendingExtra] : []),
      ];
      const res = await authFetch("/api/importer", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_source",
          sourceId,
          gymName: editSourceForm.gymName,
          city: editSourceForm.city,
          state: editSourceForm.state,
          address: editSourceForm.address,
          sourceUrl: editSourceForm.sourceUrl,
          extraUrls: combinedExtras,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        if (Array.isArray(data.sources)) setSources(data.sources);
        if (Array.isArray(data.listings)) setListings(data.listings);
        setEditingSourceId(null);
        setNewExtraUrl("");
        setFeedback(
          `Updated "${editSourceForm.gymName}" and re-synced! ${data.summary || ""}`
        );
      } else {
        setFeedback(data.error || "Could not update gym link.");
      }
    } finally {
      setSavingSource(false);
    }
  }

  function startEditingListing(item: ImportedListing) {
    setEditingListingId(item.id);
    setEditListingForm({
      title: item.title,
      externalUrl: item.externalUrl,
      priceLabel: item.priceLabel || "",
      scheduleNote: item.scheduleNote || "",
    });
  }

  async function handleSaveListing(listingId: string) {
    setSavingListing(true);
    try {
      const res = await authFetch("/api/importer", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_listing",
          listingId,
          ...editListingForm,
        }),
      });
      const data = await res.json();
      if (res.ok && data.listing) {
        setListings((prev) =>
          prev.map((l) => (l.id === listingId ? data.listing : l))
        );
        setEditingListingId(null);
        setFeedback(`Updated listing "${data.listing.title}".`);
      }
    } finally {
      setSavingListing(false);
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
    <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-10">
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
              className="w-full h-11 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:bg-brand-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-all duration-200 active:scale-[0.98]"
            >
              {adding ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                  Importing...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  Add &amp; Sync
                </>
              )}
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

      {/* Connected Gym Sources (with expandable listings per link!) */}
      <div className="mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-display font-bold text-lg text-slate-900">
              Connected Importer Links ({sources.length}) · Nightly 3 AM Sync
            </h2>
            <p className="text-xs text-slate-500">
              Click <strong>View Listings</strong> on any link to see, hide, or
              publish the exact listings created under it. ({publishedCount} live
              total)
            </p>
          </div>
          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={sourceSearch}
              onChange={(e) => setSourceSearch(e.target.value)}
              placeholder="Filter gyms or colleges..."
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-sm text-slate-500">
            Loading sources...
          </div>
        ) : (() => {
          const filteredSources = sources
            .filter((src) => {
              const q = sourceSearch.trim().toLowerCase();
              if (!q) return true;
              const srcListings = listings.filter((l) => l.sourceId === src.id);
              return (
                src.gymName.toLowerCase().includes(q) ||
                src.city.toLowerCase().includes(q) ||
                src.sourceUrl.toLowerCase().includes(q) ||
                srcListings.some((l) => l.title.toLowerCase().includes(q))
              );
            })
            .sort((a, b) => {
              const aNeeds =
                a.status === "needs_review" ||
                !a.city ||
                a.city === "United States" ||
                a.state === "US";
              const bNeeds =
                b.status === "needs_review" ||
                !b.city ||
                b.city === "United States" ||
                b.state === "US";
              if (aNeeds && !bNeeds) return -1;
              if (!aNeeds && bNeeds) return 1;
              return 0;
            });
          if (filteredSources.length === 0) {
            return (
              <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-700">
                  0 of {sources.length} sources match &ldquo;{sourceSearch}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => setSourceSearch("")}
                  className="px-3.5 py-1.5 rounded-xl bg-brand-600 text-white text-xs font-bold hover:bg-brand-700"
                >
                  Clear search
                </button>
              </div>
            );
          }
          return (
            <div className="space-y-3">
              {filteredSources.map((src) => {
                const srcListings = listings.filter((l) => l.sourceId === src.id);
                const liveCount = srcListings.filter(
                  (l) => l.status === "published"
                ).length;
                const isOpen = Boolean(expandedSources[src.id]);

                return (
                  <div
                    key={src.id}
                    className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden"
                  >
                    <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-brand-50 text-brand-700">
                            {src.platform}
                          </span>
                          {(src.extraUrls?.length || 0) > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                              <Link2 className="w-2.5 h-2.5" />
                              {(src.extraUrls?.length || 0) + 1} links
                            </span>
                          )}
                          {src.status === "needs_review" ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              {!src.city ||
                              src.city === "United States" ||
                              src.state === "US"
                                ? "Missing Address · Held"
                                : "Needs Review"}
                            </span>
                          ) : (
                            <span className="text-[11px] text-emerald-700 font-semibold inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Synced {formatRelativeTime(src.lastSyncedAt)}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500">
                            · {liveCount}/{srcListings.length} live
                          </span>
                        </div>
                        <h3 className="font-display font-bold text-base text-slate-900">
                          {src.gymName}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {src.city}, {src.state} · {src.lastSyncSummary}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSources((prev) => ({
                              ...prev,
                              [src.id]: !prev[src.id],
                            }))
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                            isOpen
                              ? "bg-brand-50 border-brand-300 text-brand-700"
                              : "bg-white border-slate-200 text-slate-700 hover:border-brand-300"
                          }`}
                        >
                          {isOpen ? "Hide" : "View"} Listings ({srcListings.length})
                          {isOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {(() => {
                          const missingAddr =
                            !src.city ||
                            src.city === "United States" ||
                            src.state === "US";
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                editingSourceId === src.id
                                  ? setEditingSourceId(null)
                                  : startEditingSource(src)
                              }
                              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                                editingSourceId === src.id
                                  ? "bg-brand-600 text-white border-brand-600"
                                  : missingAddr
                                  ? "bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100"
                                  : "bg-white border-slate-200 text-slate-700 hover:border-brand-300 hover:text-brand-700"
                              }`}
                            >
                              <Pencil className="w-3 h-3" />
                              {missingAddr ? "Add Address" : "Edit / + Link"}
                            </button>
                          );
                        })()}
                        <a
                          href={src.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:text-brand-600"
                        >
                          <Globe className="w-3.5 h-3.5 shrink-0" />
                          URL
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleSyncOne(src.id)}
                          disabled={syncingId === src.id}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-brand-50 text-xs font-semibold text-slate-700 hover:text-brand-700"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${
                              syncingId === src.id ? "animate-spin" : ""
                            }`}
                          />
                          Sync
                        </button>
                        <HoldToConfirmButton
                          label="Remove"
                          holdingLabel="Hold..."
                          ariaLabel={`Hold to remove ${src.gymName}`}
                          onConfirm={() => handleRemoveSource(src)}
                          icon={<Trash2 className="w-3.5 h-3.5" />}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-red-600 border border-transparent hover:border-red-200 hover:bg-red-50"
                        />
                      </div>
                    </div>

                    {/* Inline Edit Gym Source & Multi-Link Manager */}
                    {editingSourceId === src.id && (
                      <div className="border-t border-brand-200/80 bg-brand-50/40 p-4 sm:p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                            <Pencil className="w-3.5 h-3.5 text-brand-600" />
                            Edit Gym Info &amp; Attached Links
                          </p>
                          <button
                            type="button"
                            onClick={() => setEditingSourceId(null)}
                            className="text-slate-400 hover:text-slate-700"
                            aria-label="Close editor"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                          <div className="sm:col-span-5">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Gym / Team Name
                            </label>
                            <input
                              type="text"
                              value={editSourceForm.gymName}
                              onChange={(e) =>
                                setEditSourceForm((f) => ({
                                  ...f,
                                  gymName: e.target.value,
                                }))
                              }
                              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              City
                            </label>
                            <input
                              type="text"
                              value={editSourceForm.city}
                              onChange={(e) =>
                                setEditSourceForm((f) => ({
                                  ...f,
                                  city: e.target.value,
                                }))
                              }
                              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs"
                            />
                          </div>
                          <div className="sm:col-span-1">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              ST
                            </label>
                            <input
                              type="text"
                              maxLength={2}
                              value={editSourceForm.state}
                              onChange={(e) =>
                                setEditSourceForm((f) => ({
                                  ...f,
                                  state: e.target.value.toUpperCase(),
                                }))
                              }
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs uppercase"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Street Address
                            </label>
                            <input
                              type="text"
                              value={editSourceForm.address}
                              onChange={(e) =>
                                setEditSourceForm((f) => ({
                                  ...f,
                                  address: e.target.value,
                                }))
                              }
                              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Primary Portal / Website URL
                          </label>
                          <input
                            type="text"
                            value={editSourceForm.sourceUrl}
                            onChange={(e) =>
                              setEditSourceForm((f) => ({
                                ...f,
                                sourceUrl: e.target.value,
                              }))
                            }
                            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                          />
                        </div>

                        {/* Additional Links Attached to This Same Gym */}
                        <div className="space-y-2">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            Additional Links for This Gym (e.g. main website + iClassPro portal)
                          </label>
                          {editSourceForm.extraUrls.map((u, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={u}
                                onChange={(e) =>
                                  setEditSourceForm((f) => ({
                                    ...f,
                                    extraUrls: f.extraUrls.map((item, i) =>
                                      i === idx ? e.target.value : item
                                    ),
                                  }))
                                }
                                className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setEditSourceForm((f) => ({
                                    ...f,
                                    extraUrls: f.extraUrls.filter(
                                      (_, i) => i !== idx
                                    ),
                                  }))
                                }
                                className="px-2.5 h-9 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 text-xs font-semibold"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={newExtraUrl}
                              onChange={(e) => setNewExtraUrl(e.target.value)}
                              placeholder="Paste another link for this gym (e.g. https://portal.iclasspro.com/...)"
                              className="flex-1 h-9 px-3 rounded-lg border border-dashed border-brand-300 bg-white text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const trimmed = newExtraUrl.trim();
                                if (!trimmed) return;
                                setEditSourceForm((f) => ({
                                  ...f,
                                  extraUrls: [...f.extraUrls, trimmed],
                                }));
                                setNewExtraUrl("");
                              }}
                              className="inline-flex items-center justify-center gap-1 px-3 h-9 rounded-lg bg-white border border-brand-300 text-brand-700 hover:bg-brand-50 text-xs font-semibold shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add Link
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={savingSource}
                            onClick={() => handleSaveSource(src.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:bg-brand-400 text-white text-xs font-bold shadow-sm"
                          >
                            <Save className="w-3.5 h-3.5" />
                            {savingSource
                              ? "Saving & Re-Syncing..."
                              : "Save & Re-Sync"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSourceId(null)}
                            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Expanded Listings Specifically Under This Importer Link */}
                    {isOpen && (
                      <div className="border-t border-slate-100 bg-slate-50/70 divide-y divide-slate-100">
                        {srcListings.length === 0 ? (
                          <div className="px-5 py-4 text-xs text-slate-500">
                            No listings found under this link yet. Click{" "}
                            <strong>Sync</strong> above to scan it now.
                          </div>
                        ) : (
                          srcListings.map((item) => (
                            <div
                              key={item.id}
                              className="px-5 py-3 hover:bg-white/80 space-y-2"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                        item.status === "published"
                                          ? "bg-emerald-50 text-emerald-700"
                                          : "bg-amber-50 text-amber-700"
                                      }`}
                                    >
                                      {item.status === "published"
                                        ? "Live"
                                        : item.status === "pending_review"
                                        ? "Pending Review"
                                        : "Hidden"}
                                    </span>
                                    <span className="text-xs font-semibold text-slate-900">
                                      {item.title}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    {item.offeringType} · {item.priceLabel}
                                    {item.scheduleNote
                                      ? ` · ${item.scheduleNote}`
                                      : ""}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      editingListingId === item.id
                                        ? setEditingListingId(null)
                                        : startEditingListing(item)
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:text-brand-600"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    Edit
                                  </button>
                                  <a
                                    href={item.externalUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:text-brand-600"
                                  >
                                    Open
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleListing(item)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                                      item.status === "published"
                                        ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                                        : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                    }`}
                                  >
                                    {item.status === "published" ? (
                                      <>
                                        <EyeOff className="w-3 h-3" />
                                        Hide
                                      </>
                                    ) : (
                                      <>
                                        <Eye className="w-3 h-3" />
                                        Publish
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>

                              {editingListingId === item.id && (
                                <div className="rounded-xl bg-white border border-brand-200 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <input
                                    type="text"
                                    value={editListingForm.title}
                                    onChange={(e) =>
                                      setEditListingForm((f) => ({
                                        ...f,
                                        title: e.target.value,
                                      }))
                                    }
                                    placeholder="Listing Title"
                                    className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs"
                                  />
                                  <input
                                    type="text"
                                    value={editListingForm.externalUrl}
                                    onChange={(e) =>
                                      setEditListingForm((f) => ({
                                        ...f,
                                        externalUrl: e.target.value,
                                      }))
                                    }
                                    placeholder="Direct Booking URL"
                                    className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-mono"
                                  />
                                  <input
                                    type="text"
                                    value={editListingForm.priceLabel}
                                    onChange={(e) =>
                                      setEditListingForm((f) => ({
                                        ...f,
                                        priceLabel: e.target.value,
                                      }))
                                    }
                                    placeholder="Price (e.g. $45 or See Gym Site)"
                                    className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs"
                                  />
                                  <input
                                    type="text"
                                    value={editListingForm.scheduleNote}
                                    onChange={(e) =>
                                      setEditListingForm((f) => ({
                                        ...f,
                                        scheduleNote: e.target.value,
                                      }))
                                    }
                                    placeholder="Schedule note (e.g. Mon 4–5 PM)"
                                    className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs"
                                  />
                                  <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                                    <button
                                      type="button"
                                      disabled={savingListing}
                                      onClick={() => handleSaveListing(item.id)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
                                    >
                                      <Save className="w-3 h-3" />
                                      {savingListing ? "Saving..." : "Save Listing"}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingListingId(null)}
                                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
