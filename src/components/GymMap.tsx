"use client";

import { useCallback, useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  ArrowDown,
  ExternalLink,
  Globe,
  MapPin,
  Navigation,
} from "lucide-react";
import { GymLocation } from "@/lib/types";
import { Coordinates, formatDistance, getDistanceMiles } from "@/lib/geo";

export interface MapGymItem {
  location: GymLocation;
  totalOfferings: number;
  nativeCount: number;
  externalCount: number;
}

interface GymMapProps {
  gyms: MapGymItem[];
  selectedLocationId: string;
  onSelectLocation: (locationId: string) => void;
  userCoords: Coordinates | null;
  initialApproxCoords?: Coordinates | null;
  radiusMiles?: number;
  hasExplicitFilter?: boolean;
  onScrollToListings: () => void;
}

const US_BOUNDS = L.latLngBounds([24.5, -124.8], [49.4, -66.9]);

function getRadiusZoom(radiusMiles: number): number {
  if (radiusMiles === 10) return 11;
  if (radiusMiles === 25) return 10;
  if (radiusMiles === 50) return 9;
  if (radiusMiles === 100) return 8;
  return 10;
}

export function GymMap({
  gyms,
  selectedLocationId,
  onSelectLocation,
  userCoords,
  initialApproxCoords = null,
  radiusMiles = 0,
  hasExplicitFilter = false,
  onScrollToListings,
}: GymMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const hasAutoZoomedRef = useRef(false);
  const prevUserCoordsRef = useRef<Coordinates | null>(null);
  const prevRadiusRef = useRef<number>(radiusMiles);
  const prevFilterRef = useRef<boolean>(hasExplicitFilter);

  const gymsRef = useRef<MapGymItem[]>(gyms);
  const selectedIdRef = useRef<string>(selectedLocationId);
  const userCoordsRef = useRef<Coordinates | null>(userCoords);
  const onSelectRef = useRef(onSelectLocation);

  gymsRef.current = gyms;
  selectedIdRef.current = selectedLocationId;
  userCoordsRef.current = userCoords;
  onSelectRef.current = onSelectLocation;

  const renderMarkers = useCallback(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const currentZoom = map.getZoom();
    const currentGyms = gymsRef.current;
    const currentSelectedId = selectedIdRef.current;
    const currentUserCoords = userCoordsRef.current;

    // Separate the currently selected gym so it is never absorbed into a cluster
    const selectedItem = currentSelectedId
      ? currentGyms.find((g) => g.location.id === currentSelectedId)
      : undefined;
    const clusterableGyms = selectedItem
      ? currentGyms.filter((g) => g.location.id !== currentSelectedId)
      : currentGyms;

    // Zoom-aware pixel clustering (clusters pins within 38px when zoomed out < 11)
    const clusters: { items: MapGymItem[]; anchorPt: L.Point }[] = [];
    if (currentZoom < 11 && clusterableGyms.length > 1) {
      for (const item of clusterableGyms) {
        const pt = map.latLngToLayerPoint([
          item.location.lat,
          item.location.lng,
        ]);
        const match = clusters.find((c) => c.anchorPt.distanceTo(pt) <= 38);
        if (match) {
          match.items.push(item);
        } else {
          clusters.push({ items: [item], anchorPt: pt });
        }
      }
    } else {
      for (const item of clusterableGyms) {
        const pt = map.latLngToLayerPoint([
          item.location.lat,
          item.location.lng,
        ]);
        clusters.push({ items: [item], anchorPt: pt });
      }
    }

    for (const cluster of clusters) {
      if (cluster.items.length === 1) {
        const { location, totalOfferings } = cluster.items[0];
        const icon = L.divIcon({
          className: "cheersphere-pin-wrapper",
          html: `
            <div style="
              display:flex;align-items:center;justify-content:center;
              width:34px;height:34px;
              border-radius:9999px;
              background:#1d4ed8;
              color:#ffffff;
              font-weight:800;
              font-size:12px;
              border:2.5px solid #ffffff;
              box-shadow:0 5px 14px rgba(15,23,42,0.26);
            ">
              ${totalOfferings}
            </div>
          `,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });
        const marker = L.marker([location.lat, location.lng], { icon });
        marker.on("click", () => {
          onSelectRef.current(location.id);
        });
        marker.addTo(layer);
      } else {
        const count = cluster.items.length;
        const avgLat =
          cluster.items.reduce((s, g) => s + g.location.lat, 0) / count;
        const avgLng =
          cluster.items.reduce((s, g) => s + g.location.lng, 0) / count;

        const icon = L.divIcon({
          className: "cheersphere-cluster-wrapper",
          html: `
            <div style="
              display:flex;align-items:center;justify-content:center;
              width:42px;height:42px;
              border-radius:9999px;
              background:#1e3a8a;
              color:#ffffff;
              font-weight:800;
              font-size:13px;
              border:3px solid #ffffff;
              box-shadow:0 0 0 4px rgba(29,78,216,0.22), 0 6px 18px rgba(15,23,42,0.3);
            ">
              ${count}
            </div>
          `,
          iconSize: [42, 42],
          iconAnchor: [21, 21],
        });

        const marker = L.marker([avgLat, avgLng], { icon });
        marker.on("click", () => {
          const bounds = L.latLngBounds(
            cluster.items.map((g) => [g.location.lat, g.location.lng])
          );
          map.flyToBounds(bounds, {
            padding: [48, 48],
            maxZoom: Math.min(13, currentZoom + 3),
            duration: 0.7,
          });
        });
        marker.addTo(layer);
      }
    }

    if (selectedItem) {
      const { location, totalOfferings } = selectedItem;
      const icon = L.divIcon({
        className: "cheersphere-pin-wrapper",
        html: `
          <div style="
            display:flex;align-items:center;justify-content:center;
            width:42px;height:42px;
            border-radius:9999px;
            background:#0f172a;
            color:#ffffff;
            font-weight:800;
            font-size:14px;
            border:3px solid #ffffff;
            box-shadow:0 8px 20px rgba(15,23,42,0.36);
          ">
            ${totalOfferings}
          </div>
        `,
        iconSize: [42, 42],
        iconAnchor: [21, 21],
      });
      const marker = L.marker([location.lat, location.lng], {
        icon,
        zIndexOffset: 500,
      });
      marker.on("click", () => {
        onSelectRef.current("");
      });
      marker.addTo(layer);
    }

    if (currentUserCoords) {
      const userIcon = L.divIcon({
        className: "cheersphere-user-pin",
        html: `
          <div style="
            width:16px;height:16px;border-radius:9999px;
            background:#0284c7;border:3px solid #ffffff;
            box-shadow:0 0 0 6px rgba(2,132,199,0.25);
          "></div>
        `,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      L.marker([currentUserCoords.lat, currentUserCoords.lng], {
        icon: userIcon,
        interactive: false,
      }).addTo(layer);
    }
  }, []);

  // Initialize Leaflet map once framed on the full continental United States
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [39.5, -98.35],
      zoom: 4,
      minZoom: 3,
      zoomControl: false,
      attributionControl: true,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    L.control.zoom({ position: "topright" }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = layerGroup;

    map.fitBounds(US_BOUNDS, { padding: [16, 16] });
    renderMarkers();

    const handleZoomEnd = () => renderMarkers();
    map.on("zoomend", handleZoomEnd);

    return () => {
      map.off("zoomend", handleZoomEnd);
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, [renderMarkers]);

  // Re-render markers whenever data, selection, or user coords change
  useEffect(() => {
    renderMarkers();
  }, [gyms, selectedLocationId, userCoords, renderMarkers]);

  // One-time intro animation: open on full US map, then smoothly zoom in toward the user
  useEffect(() => {
    const map = mapRef.current;
    if (!map || hasAutoZoomedRef.current) return;
    if (selectedLocationId || hasExplicitFilter) return;

    const target = userCoords || initialApproxCoords;
    if (!target) return;

    hasAutoZoomedRef.current = true;
    const zoomLevel = userCoords ? 10 : 8;
    const timer = window.setTimeout(() => {
      if (!mapRef.current) return;
      mapRef.current.flyTo([target.lat, target.lng], zoomLevel, {
        duration: 1.4,
      });
    }, 650);

    return () => window.clearTimeout(timer);
  }, [userCoords, initialApproxCoords, selectedLocationId, hasExplicitFilter]);

  // Fly to selected gym pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedLocationId) return;
    const target = gyms.find((g) => g.location.id === selectedLocationId);
    if (target) {
      map.flyTo([target.location.lat, target.location.lng], 12, {
        duration: 0.6,
      });
    }
  }, [selectedLocationId, gyms]);

  // Fly to user coordinates when user clicks "Near me" or adjusts radius
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const coordsNewlySet = Boolean(userCoords && !prevUserCoordsRef.current);
    const radiusChanged = Boolean(
      userCoords && radiusMiles !== prevRadiusRef.current
    );

    prevUserCoordsRef.current = userCoords;
    prevRadiusRef.current = radiusMiles;

    if ((coordsNewlySet || radiusChanged) && userCoords && !selectedLocationId) {
      hasAutoZoomedRef.current = true;
      map.flyTo(
        [userCoords.lat, userCoords.lng],
        getRadiusZoom(radiusMiles),
        { duration: 1.1 }
      );
    }
  }, [userCoords, radiusMiles, selectedLocationId]);

  // Fit bounds when an explicit state/search filter is active
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const filterChanged = hasExplicitFilter !== prevFilterRef.current;
    prevFilterRef.current = hasExplicitFilter;

    if (hasExplicitFilter && !selectedLocationId && gyms.length > 0) {
      hasAutoZoomedRef.current = true;
      if (gyms.length === 1) {
        map.flyTo([gyms[0].location.lat, gyms[0].location.lng], 11, {
          duration: 0.7,
        });
      } else {
        const bounds = L.latLngBounds(
          gyms.map((g) => [g.location.lat, g.location.lng])
        );
        map.flyToBounds(bounds, {
          padding: [42, 42],
          maxZoom: 11,
          duration: 0.7,
        });
      }
    } else if (filterChanged && !hasExplicitFilter && !selectedLocationId) {
      map.flyToBounds(US_BOUNDS, { padding: [16, 16], duration: 0.9 });
    }
  }, [hasExplicitFilter, gyms, selectedLocationId]);

  const handleResetFullUS = () => {
    const map = mapRef.current;
    onSelectLocation("");
    if (map) {
      map.flyToBounds(US_BOUNDS, { padding: [16, 16], duration: 1.0 });
    }
  };

  const selectedGym = gyms.find((g) => g.location.id === selectedLocationId);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200/90 shadow-card bg-slate-100 mb-5 sm:mb-6">
      <div
        ref={containerRef}
        className="w-full h-[380px] sm:h-[460px] z-0"
      />

      {/* Top-Left Summary Pill */}
      <div className="absolute top-3 left-3 z-[400] bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-200/90 shadow-sm text-xs font-semibold text-slate-800 flex items-center gap-1.5">
        <MapPin className="w-3.5 h-3.5 text-brand-600" />
        {gyms.length} {gyms.length === 1 ? "Gym" : "Gyms"} · Tap a pin to filter
      </div>

      {/* Bottom Floating Card: Selected Gym OR Jump to Listings + Full US Reset */}
      {selectedGym ? (
        <div className="absolute bottom-3 inset-x-3 z-[400] bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200 shadow-elevated p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="font-display font-bold text-sm sm:text-base text-slate-900 truncate">
                {selectedGym.location.name}
              </p>
              {userCoords && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-full shrink-0">
                  <Navigation className="w-3 h-3" />
                  {formatDistance(
                    getDistanceMiles(userCoords, {
                      lat: selectedGym.location.lat,
                      lng: selectedGym.location.lng,
                    })
                  )}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {selectedGym.location.address} · {selectedGym.totalOfferings}{" "}
              offerings ({selectedGym.nativeCount} native,{" "}
              {selectedGym.externalCount} gym portal)
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={selectedGym.location.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1"
            >
              Directions
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={onScrollToListings}
              className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              See Listings
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            onClick={onScrollToListings}
            className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-md hover:bg-white px-3.5 py-2 rounded-xl border border-slate-200 shadow-md text-xs font-semibold text-brand-700 inline-flex items-center gap-1.5"
          >
            Search &amp; listings
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetFullUS}
            className="absolute bottom-3 right-3 z-[400] bg-white/95 backdrop-blur-md hover:bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-md text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
          >
            <Globe className="w-3.5 h-3.5 text-brand-600" />
            Full US
          </button>
        </>
      )}
    </div>
  );
}
