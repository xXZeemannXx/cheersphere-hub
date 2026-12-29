import type { Service, ServiceOption, SkillCategory } from "./types";

export interface ServicePriceRange {
  minCents: number;
  maxCents: number;
  hasMultiplePrices: boolean;
}

export function formatPrice(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

function getValidOptions(service: Pick<Service, "options">): ServiceOption[] {
  if (!Array.isArray(service.options)) return [];
  return service.options.filter(
    (opt): opt is ServiceOption =>
      Boolean(opt) &&
      typeof opt.priceCents === "number" &&
      Number.isFinite(opt.priceCents) &&
      opt.priceCents >= 0
  );
}

export function getServicePriceRange(
  service: Pick<Service, "options">
): ServicePriceRange | null {
  const valid = getValidOptions(service);
  if (valid.length === 0) return null;
  let minCents = valid[0].priceCents;
  let maxCents = valid[0].priceCents;
  for (let i = 1; i < valid.length; i += 1) {
    const p = valid[i].priceCents;
    if (p < minCents) minCents = p;
    if (p > maxCents) maxCents = p;
  }
  return {
    minCents,
    maxCents,
    hasMultiplePrices: maxCents > minCents,
  };
}

export function getLowestPriceCents(service: Pick<Service, "options">): number {
  return getServicePriceRange(service)?.minCents ?? 0;
}

export function getDefaultOptionForService(
  service: Pick<Service, "options">
): ServiceOption | undefined {
  const valid = getValidOptions(service);
  if (valid.length === 0) return undefined;
  let best = valid[0];
  for (let i = 1; i < valid.length; i += 1) {
    if (valid[i].priceCents < best.priceCents) {
      best = valid[i];
    }
  }
  return best;
}

export function formatServiceStartingPrice(
  service: Pick<Service, "options">
): string {
  const range = getServicePriceRange(service);
  if (!range) return "";
  return `${formatPrice(range.minCents)}${range.hasMultiplePrices ? "+" : ""}`;
}

export function getLowestPriceAcrossServices(
  services: Pick<Service, "options">[]
): number | null {
  let lowest: number | null = null;
  for (const svc of services) {
    const range = getServicePriceRange(svc);
    if (!range) continue;
    if (lowest === null || range.minCents < lowest) {
      lowest = range.minCents;
    }
  }
  return lowest;
}

export function formatCategoryStartingPrice(
  services: Pick<Service, "category" | "options">[],
  category: SkillCategory | string
): string | null {
  const matching = services.filter((s) => s.category === category);
  const minCents = getLowestPriceAcrossServices(matching);
  return minCents !== null ? `From ${formatPrice(minCents)}` : null;
}

export function formatCoachStartingPrice(
  services: Pick<Service, "options">[]
): string | null {
  const minCents = getLowestPriceAcrossServices(services);
  return minCents !== null ? `From ${formatPrice(minCents)}` : null;
}
