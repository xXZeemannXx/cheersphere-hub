"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { ArrowDown, ExternalLink, MapPin, Navigation } from "lucide-react";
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
  onScrollToListings: () => void;
}

export function GymMap({
  gyms,
  selectedLocationId,
  onSelectLocation,
  userCoords,
  onScrollToListings,
}: GymMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [40.2, -74.45],
      zoom: 9,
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

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Update markers & bounds whenever gyms, selection, or user location changes
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const boundsPoints: L.LatLngExpression[] = [];

    gyms.forEach(({ location, totalOfferings }) => {
      const isSelected = location.id === selectedLocationId;
      boundsPoints.push([location.lat, location.lng]);

      const icon = L.divIcon({
        className: "cheersphere-pin-wrapper",
        html: `
          <div style="
            display:flex;align-items:center;justify-content:center;
            width:${isSelected ? "42px" : "36px"};
            height:${isSelected ? "42px" : "36px"};
            border-radius:9999px;
            background:${isSelected ? "#0f172a" : "#1d4ed8"};
            color:#ffffff;
            font-weight:800;
            font-size:${isSelected ? "14px" : "13px"};
            border:3px solid #ffffff;
            box-shadow:0 6px 18px rgba(15,23,42,0.28);
            transition:transform 0.2s ease;
          ">
            ${totalOfferings}
          </div>
        `,
        iconSize: isSelected ? [42, 42] : [36, 36],
        iconAnchor: isSelected ? [21, 21] : [18, 18],
      });

      const marker = L.marker([location.lat, location.lng], { icon });
      marker.on("click", () => {
        onSelectLocation(isSelected ? "" : location.id);
      });
      marker.addTo(layer);
    });

    if (userCoords) {
      boundsPoints.push([userCoords.lat, userCoords.lng]);
      const userIcon = L.divIcon({
        className: "cheersphere-user-pin",
        html: `
          <div style="
            width:18px;height:18px;border-radius:9999px;
            background:#0284c7;border:3px solid #ffffff;
            box-shadow:0 0 0 6px rgba(2,132,199,0.25);
          "></div>
        `,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      L.marker([userCoords.lat, userCoords.lng], {
        icon: userIcon,
        interactive: false,
      }).addTo(layer);
    }

    if (selectedLocationId) {
      const target = gyms.find((g) => g.location.id === selectedLocationId);
      if (target) {
        map.flyTo([target.location.lat, target.location.lng], 12, {
          duration: 0.6,
        });
        return;
      }
    }

    if (boundsPoints.length > 1) {
      map.fitBounds(L.latLngBounds(boundsPoints), {
        padding: [42, 42],
        maxZoom: 11,
      });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 11);
    }
  }, [gyms, selectedLocationId, userCoords, onSelectLocation]);

  const selectedGym = gyms.find((g) => g.location.id === selectedLocationId);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200/90 shadow-card bg-slate-100 mb-6">
      <div
        ref={containerRef}
        className="w-full h-[360px] sm:h-[430px] z-0"
      />

      {/* Top-Left Summary Pill */}
      <div className="absolute top-3 left-3 z-[400] bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-200/90 shadow-sm text-xs font-semibold text-slate-800 flex items-center gap-1.5">
        <MapPin className="w-3.5 h-3.5 text-brand-600" />
        {gyms.length} Gyms · Tap a pin to filter
      </div>

      {/* Bottom Floating Card: Selected Gym OR Jump to Listings */}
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
        <button
          type="button"
          onClick={onScrollToListings}
          className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-md hover:bg-white px-3.5 py-2 rounded-xl border border-slate-200 shadow-md text-xs font-semibold text-brand-700 inline-flex items-center gap-1.5"
        >
          Search &amp; listings
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
