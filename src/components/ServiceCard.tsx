import Link from "next/link";
import { ArrowRight, Clock, MapPin, Star, Sparkles } from "lucide-react";
import { getCoachById, getLocationById } from "@/lib/data";
import { formatServiceStartingPrice, getServicePriceRange } from "@/lib/pricing";
import { Service } from "@/lib/types";
import { CoachAvatar } from "./CoachAvatar";

export function ServiceCard({ service }: { service: Service }) {
  const coach = getCoachById(service.coachId);
  const locations = service.locationIds
    .map((id) => getLocationById(id))
    .filter(Boolean);
  const priceRange = getServicePriceRange(service);
  const startingPriceLabel = formatServiceStartingPrice(service);
  const durations = service.options.map((o) => `${o.durationMinutes} min`);

  return (
    <div className="group bg-white rounded-2xl border border-slate-200/90 shadow-card hover:shadow-elevated hover:border-brand-300 transition-all duration-200 flex flex-col overflow-hidden">
      <div className="p-6 flex-1 flex flex-col">
        {/* Top Row Badges */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-brand-50 text-brand-700 border border-brand-100 whitespace-nowrap">
            {service.category}
          </span>
          {service.popular ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 whitespace-nowrap shrink-0">
              <Sparkles className="w-3 h-3" />
              Popular
            </span>
          ) : (
            <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
              {service.ageRange}
            </span>
          )}
        </div>

        {/* Title & Description */}
        <h3 className="font-display font-bold text-lg text-slate-900 group-hover:text-brand-700 transition-colors">
          {service.title}
        </h3>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed line-clamp-2">
          {service.shortDescription}
        </p>

        {/* Coach Row */}
        {coach && (
          <Link
            href={`/coaches/${coach.slug}`}
            className="mt-4 flex items-center gap-3 p-2.5 -mx-2.5 rounded-xl hover:bg-slate-50 transition-colors"
          >
            <CoachAvatar coach={coach} size="sm" shape="circle" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {coach.name}
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 shrink-0">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {coach.rating.toFixed(1)}
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">
                {coach.yearsExperience}+ yrs exp · {coach.city}, {coach.state}
              </p>
            </div>
          </Link>
        )}

        {/* Metadata */}
        <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {durations.join(" or ")} · {service.level} ({service.ageRange})
            </span>
          </div>
          <div className="flex items-start gap-2">
            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            <span className="line-clamp-1">
              {locations.map((l) => l?.shortName).join(" · ")}
            </span>
          </div>
        </div>
      </div>

      {/* Footer Price + Action */}
      <div className="px-6 py-4 bg-slate-50/90 border-t border-slate-100 flex items-center justify-between gap-4">
        <div>
          <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 block">
            {priceRange?.hasMultiplePrices ? "Starting at" : "Session price"}
          </span>
          <span className="font-display font-extrabold text-xl text-slate-900">
            {startingPriceLabel}
          </span>
        </div>
        <Link
          href={`/book?service=${service.id}`}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm transition-all"
        >
          Book Now
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
