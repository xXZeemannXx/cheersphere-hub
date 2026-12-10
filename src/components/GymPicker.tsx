"use client";

import { useState } from "react";
import { GymLocation } from "@/lib/types";

export interface CustomGymDraft {
  name: string;
  streetAddress: string;
  city: string;
  state: string;
  zip?: string;
  waiverNote?: string;
  waiverUrl?: string;
}

function normText(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function streetPrefix(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join(" ");
}

export function findDuplicateGyms(
  allLocations: GymLocation[],
  draft: { name?: string; streetAddress?: string; city?: string }
): GymLocation[] {
  const typedNameNorm = normText(draft.name || "");
  const typedStreetPref = streetPrefix(draft.streetAddress || "");
  const typedCityNorm = normText(draft.city || "");

  if (typedNameNorm.length < 4 && typedStreetPref.length < 4) return [];

  return allLocations.filter((loc) => {
    const locNameNorm = normText(loc.name);
    const locStreetPref = streetPrefix(loc.address);
    const locCityNorm = normText(loc.city);
    const nameSimilar =
      typedNameNorm.length >= 4 &&
      (locNameNorm.includes(typedNameNorm) ||
        typedNameNorm.includes(locNameNorm));
    const addressSimilar =
      typedStreetPref.length >= 4 &&
      /^\d+/.test(typedStreetPref) &&
      locStreetPref === typedStreetPref &&
      (!typedCityNorm || locCityNorm === typedCityNorm);
    return nameSimilar || addressSimilar;
  });
}

interface GymPickerProps {
  label?: string;
  allLocations: GymLocation[];
  selectedLocationId: string;
  onSelectLocationId: (id: string) => void;
  /** Optional: allow choosing "__any__" ("Either of My Gyms") for Weekly Availability */
  allowEitherGym?: boolean;
  /** Draft values when adding a brand new gym */
  customGym: CustomGymDraft;
  onChangeCustomGym: (next: CustomGymDraft) => void;
  /** Whether to show City/ST/ZIP fields in the new-gym form (default true) */
  showCityStateZip?: boolean;
  /** Whether to show Arrival/Check-in note input in the new-gym form */
  showWaiverNote?: boolean;
  errorMessage?: string | null;
}

export function GymPicker({
  label = "Gym Location *",
  allLocations,
  selectedLocationId,
  onSelectLocationId,
  allowEitherGym = false,
  customGym,
  onChangeCustomGym,
  showCityStateZip = true,
  showWaiverNote = false,
  errorMessage,
}: GymPickerProps) {
  const [gymSearch, setGymSearch] = useState("");
  const isCustomMode = selectedLocationId === "__custom__";
  const isEitherMode = allowEitherGym && selectedLocationId === "__any__";
  const selectedLoc =
    selectedLocationId && !isCustomMode && !isEitherMode
      ? allLocations.find((l) => l.id === selectedLocationId)
      : null;

  const q = gymSearch.trim().toLowerCase();
  const filteredLocs = q
    ? allLocations
        .filter((loc) =>
          `${loc.name} ${loc.city} ${loc.state} ${loc.address}`
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 6)
    : [];

  const possibleDuplicates = isCustomMode
    ? findDuplicateGyms(allLocations, customGym)
    : [];

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-slate-700">{label}</label>
        {(selectedLoc || isCustomMode || isEitherMode) && (
          <button
            type="button"
            onClick={() => {
              onSelectLocationId("");
              setGymSearch("");
            }}
            className="text-[11px] font-semibold text-brand-600 hover:underline"
          >
            Search Again
          </button>
        )}
      </div>

      {isEitherMode ? (
        <div className="rounded-xl bg-brand-50 border border-brand-200 px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold text-brand-900">
              Either of My Gyms
            </p>
            <p className="text-[11px] text-brand-700">
              First booking locks the day to that gym
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelectLocationId("");
              setGymSearch("");
            }}
            className="text-xs font-bold text-brand-700 hover:underline shrink-0"
          >
            Change
          </button>
        </div>
      ) : selectedLoc ? (
        <div className="rounded-xl bg-brand-50 border border-brand-200 px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold text-brand-900 truncate">
              {selectedLoc.name}
            </p>
            <p className="text-[11px] text-brand-700 truncate">
              {selectedLoc.address}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelectLocationId("");
              setGymSearch("");
            }}
            className="text-xs font-bold text-brand-700 hover:underline shrink-0"
          >
            Change
          </button>
        </div>
      ) : !isCustomMode ? (
        <div className="space-y-2">
          <input
            type="text"
            value={gymSearch}
            onChange={(e) => setGymSearch(e.target.value)}
            placeholder="Type gym name or city..."
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
          />

          {q && (
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-1.5 space-y-1 max-h-52 overflow-y-auto">
              {filteredLocs.map((loc) => (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => {
                    onSelectLocationId(loc.id);
                    setGymSearch("");
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-slate-700 hover:bg-brand-50 hover:text-brand-800 transition-colors"
                >
                  <span className="font-semibold">{loc.name}</span>{" "}
                  <span className="text-slate-500">
                    ({loc.city}, {loc.state})
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onSelectLocationId("__custom__");
                  if (!customGym.name.trim()) {
                    onChangeCustomGym({
                      ...customGym,
                      name: gymSearch.trim(),
                    });
                  }
                }}
                className="w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold text-brand-700 hover:bg-brand-50 border-t border-slate-100 mt-1"
              >
                Don&apos;t see your gym? Add it here →
              </button>
            </div>
          )}

          {!q && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onSelectLocationId("__custom__")}
                className="text-[11px] font-semibold text-brand-600 hover:underline"
              >
                Don&apos;t see your gym? Add it here
              </button>
              {allowEitherGym && (
                <button
                  type="button"
                  onClick={() => onSelectLocationId("__any__")}
                  className="text-[11px] font-semibold text-slate-600 hover:text-brand-700 hover:underline"
                >
                  Use &ldquo;Either of My Gyms&rdquo;
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-brand-50/60 border border-brand-200 p-3.5 space-y-2.5">
          {possibleDuplicates.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 p-2.5 space-y-1.5">
              <p className="text-[11px] font-bold text-amber-900">
                This looks like a gym already on CheerSphere:
              </p>
              {possibleDuplicates.slice(0, 2).map((dup) => (
                <div
                  key={dup.id}
                  className="flex items-center justify-between gap-2 bg-white rounded-lg px-2.5 py-1.5 border border-amber-200"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {dup.name}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">
                      {dup.address}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectLocationId(dup.id);
                      setGymSearch("");
                    }}
                    className="px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-bold shrink-0"
                  >
                    Use This Gym
                  </button>
                </div>
              ))}
            </div>
          )}

          <input
            type="text"
            placeholder="Gym Name (e.g., Fantasy Elite Athletics)"
            value={customGym.name}
            onChange={(e) =>
              onChangeCustomGym({ ...customGym, name: e.target.value })
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
          />
          <input
            type="text"
            placeholder="Street Address (e.g., 299 Bucheimer Rd)"
            value={customGym.streetAddress}
            onChange={(e) =>
              onChangeCustomGym({ ...customGym, streetAddress: e.target.value })
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
          />

          {showCityStateZip && (
            <div className="grid grid-cols-5 gap-2">
              <input
                type="text"
                placeholder="City"
                value={customGym.city}
                onChange={(e) =>
                  onChangeCustomGym({ ...customGym, city: e.target.value })
                }
                className="col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
              <input
                type="text"
                placeholder="ST"
                maxLength={2}
                value={customGym.state}
                onChange={(e) =>
                  onChangeCustomGym({
                    ...customGym,
                    state: e.target.value.toUpperCase(),
                  })
                }
                className="col-span-1 px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs uppercase"
              />
              <input
                type="text"
                placeholder="ZIP"
                value={customGym.zip || ""}
                onChange={(e) =>
                  onChangeCustomGym({ ...customGym, zip: e.target.value })
                }
                className="col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
          )}

          {showWaiverNote && (
            <div className="space-y-2">
              <input
                type="url"
                placeholder="Gym Waiver Link (optional, e.g., https://waiver.smartwaiver.com/...)"
                value={customGym.waiverUrl || ""}
                onChange={(e) =>
                  onChangeCustomGym({ ...customGym, waiverUrl: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
              <input
                type="text"
                placeholder="Waiver / Check-In Note (optional, e.g., Facility waiver required at check-in)"
                value={customGym.waiverNote || ""}
                onChange={(e) =>
                  onChangeCustomGym({ ...customGym, waiverNote: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
              />
            </div>
          )}

          {errorMessage && (
            <p className="text-[11px] font-semibold text-red-600">
              {errorMessage}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
