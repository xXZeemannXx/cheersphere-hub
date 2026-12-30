import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";
import type { Service } from "../src/lib/types";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, "..");

function loadTsModule<T>(relPath: string): T {
  const fullPath = path.join(ROOT, relPath);
  const cache = new Map<string, { exports: unknown }>();

  function compile(filePath: string): { exports: unknown } {
    const resolved = fs.existsSync(filePath)
      ? filePath
      : fs.existsSync(`${filePath}.ts`)
      ? `${filePath}.ts`
      : filePath;
    if (cache.has(resolved)) return cache.get(resolved)!;

    const source = fs.readFileSync(resolved, "utf-8");
    const transpiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
      fileName: resolved,
    });

    const mod: { exports: Record<string, unknown> } = { exports: {} };
    cache.set(resolved, mod);

    const localRequire = (specifier: string) => {
      if (specifier.startsWith(".")) {
        return compile(path.resolve(path.dirname(resolved), specifier)).exports;
      }
      return require(specifier);
    };

    const fn = new Function("exports", "require", "module", transpiled.outputText);
    fn(mod.exports, localRequire, mod);
    return mod;
  }

  return compile(fullPath).exports as T;
}

const {
  formatCategoryStartingPrice,
  formatCoachStartingPrice,
  formatPrice,
  formatServiceStartingPrice,
  getDefaultOptionForService,
  getLowestPriceCents,
  getServicePriceRange,
} = loadTsModule<{
  formatCategoryStartingPrice: (
    services: Pick<Service, "category" | "options">[],
    category: string
  ) => string | null;
  formatCoachStartingPrice: (services: Pick<Service, "options">[]) => string | null;
  formatPrice: (cents: number) => string;
  formatServiceStartingPrice: (service: Pick<Service, "options">) => string;
  getDefaultOptionForService: (
    service: Pick<Service, "options">
  ) => Service["options"][number] | undefined;
  getLowestPriceCents: (service: Pick<Service, "options">) => number;
  getServicePriceRange: (
    service: Pick<Service, "options">
  ) => { minCents: number; maxCents: number; hasMultiplePrices: boolean } | null;
}>("src/lib/pricing.ts");

const dataMod = loadTsModule<{
  SERVICES: Service[];
  LEGACY_SERVICES: Service[];
  LEGACY_SERVICE_ALIASES: Record<string, string>;
  resolveServiceAliasId: (id: string) => string;
  getServiceById: (id: string) => Service | undefined;
}>("src/lib/data.ts");

test("formatServiceStartingPrice omits + for single-option lessons and adds + only for multiple distinct prices", () => {
  assert.equal(
    formatServiceStartingPrice({
      options: [{ id: "a", durationMinutes: 60, priceCents: 10000, label: "60m" }],
    }),
    "$100"
  );
  assert.equal(
    formatServiceStartingPrice({
      options: [{ id: "a", durationMinutes: 30, priceCents: 5000, label: "30m" }],
    }),
    "$50"
  );
  assert.equal(
    formatServiceStartingPrice({
      options: [
        { id: "a", durationMinutes: 60, priceCents: 13500, label: "60m" },
        { id: "b", durationMinutes: 90, priceCents: 17000, label: "90m" },
      ],
    }),
    "$135+"
  );
  // Multiple options with the same price should NOT add '+'
  assert.equal(
    formatServiceStartingPrice({
      options: [
        { id: "a", durationMinutes: 60, priceCents: 8000, label: "In-gym" },
        { id: "b", durationMinutes: 60, priceCents: 8000, label: "Virtual" },
      ],
    }),
    "$80"
  );
  assert.equal(formatPrice(13550), "$135.50");
  assert.equal(formatServiceStartingPrice({ options: [] }), "");
  assert.equal(getServicePriceRange({ options: [] }), null);
});

test("getDefaultOptionForService always selects the lowest-priced option regardless of order", () => {
  const outOfOrder: Service = {
    id: "test-coed",
    slug: "test-coed",
    coachId: "zach-lemunyon",
    title: "Coed Stunting",
    category: "Coed Stunting",
    shortDescription: "",
    description: "",
    highlights: [],
    level: "All Levels",
    ageRange: "Ages 6+",
    locationIds: ["nj-premier-allstars"],
    options: [
      { id: "opt-90", durationMinutes: 90, priceCents: 17000, label: "90m" },
      { id: "opt-60", durationMinutes: 60, priceCents: 13500, label: "60m" },
    ],
  };

  const defaultOpt = getDefaultOptionForService(outOfOrder);
  assert.equal(defaultOpt?.id, "opt-60");
  assert.equal(defaultOpt?.priceCents, 13500);
  assert.equal(getLowestPriceCents(outOfOrder), 13500);
  assert.equal(formatServiceStartingPrice(outOfOrder), "$135+");
});

test("all catalog services match confirmed live Supabase starting prices and default booking options", () => {
  const expectedByServiceId: Record<string, { lowestCents: number; formatted: string }> = {
    "coed-stunting-zach": { lowestCents: 13500, formatted: "$135+" },
    "tumbling-zach": { lowestCents: 9000, formatted: "$90+" },
    "coed-stunting-antonella": { lowestCents: 10000, formatted: "$100" },
    "flyer-flexibility-antonella": { lowestCents: 5000, formatted: "$50" },
    "svc_theodore-barr_coed-stunting_6sju": { lowestCents: 13700, formatted: "$137" },
    "strength-conditioning-theodore": { lowestCents: 8000, formatted: "$80" },
  };

  assert.equal(dataMod.SERVICES.length, Object.keys(expectedByServiceId).length);

  for (const svc of dataMod.SERVICES) {
    const expected = expectedByServiceId[svc.id];
    assert.ok(expected, `Unexpected service id in SERVICES: ${svc.id}`);
    const defaultOpt = getDefaultOptionForService(svc);
    assert.ok(defaultOpt, `Service ${svc.id} has no valid booking option`);
    const lowestCents = getLowestPriceCents(svc);
    assert.equal(lowestCents, defaultOpt.priceCents, `${svc.id} lowest price must equal default booking option`);
    assert.equal(lowestCents, expected.lowestCents, `${svc.id} lowest cents mismatch`);
    assert.equal(formatServiceStartingPrice(svc), expected.formatted, `${svc.id} formatted starting price mismatch`);
  }
});

test("category and coach starting prices match live catalog", () => {
  assert.equal(formatCategoryStartingPrice(dataMod.SERVICES, "Tumbling"), "From $90");
  assert.equal(formatCategoryStartingPrice(dataMod.SERVICES, "Coed Stunting"), "From $100");
  assert.equal(formatCategoryStartingPrice(dataMod.SERVICES, "Flyer Training"), "From $50");
  assert.equal(formatCategoryStartingPrice(dataMod.SERVICES, "Strength & College Prep"), "From $80");
  assert.equal(formatCategoryStartingPrice(dataMod.SERVICES, "Jumps"), null);

  const byCoach = (coachId: string) =>
    dataMod.SERVICES.filter((s) => s.coachId === coachId);
  assert.equal(formatCoachStartingPrice(byCoach("zach-lemunyon")), "From $90");
  assert.equal(formatCoachStartingPrice(byCoach("antonella-rinaldo")), "From $50");
  assert.equal(formatCoachStartingPrice(byCoach("theodore-barr")), "From $80");
});

test("legacy coed-flying-theodore record is preserved and aliased to Theodore's live Coed Stunting service", () => {
  assert.ok(
    dataMod.LEGACY_SERVICES.some((s) => s.id === "coed-flying-theodore"),
    "Legacy coed-flying-theodore record must be preserved"
  );
  assert.equal(
    dataMod.resolveServiceAliasId("coed-flying-theodore"),
    "svc_theodore-barr_coed-stunting_6sju"
  );
  const resolved = dataMod.getServiceById("coed-flying-theodore");
  assert.equal(resolved?.id, "svc_theodore-barr_coed-stunting_6sju");
  assert.equal(resolved ? formatServiceStartingPrice(resolved) : "", "$137");
});

test("Stripe Destination Charge application fee matches Coach Hub net payout calculator", () => {
  const coachTierMod = loadTsModule<{
    calculateNetPayout: (grossDollars: number) => {
      grossCents: number;
      stripeFeeCents: number;
      platformFeeCents: number;
      netCents: number;
    };
  }>("src/lib/coachTier.ts");

  const stripeMod = loadTsModule<{
    calculateStripeProcessingFeeCents: (amountCents: number) => number;
    calculatePlatformFeeCents: (amountCents: number) => number;
    calculateDestinationApplicationFeeCents: (amountCents: number) => number;
  }>("src/lib/stripe.ts");

  for (const grossDollars of [50, 100, 135, 137, 170]) {
    const grossCents = grossDollars * 100;
    const calc = coachTierMod.calculateNetPayout(grossDollars);
    const stripeFee = stripeMod.calculateStripeProcessingFeeCents(grossCents);
    const platformFee = stripeMod.calculatePlatformFeeCents(grossCents);
    const appFee = stripeMod.calculateDestinationApplicationFeeCents(grossCents);

    assert.equal(appFee, stripeFee + platformFee);
    assert.equal(grossCents - appFee, calc.netCents);
  }

  assert.equal(stripeMod.calculateDestinationApplicationFeeCents(13500), 625);
  assert.equal(13500 - 625, 12875);
  assert.equal(stripeMod.calculateDestinationApplicationFeeCents(13700), 633);
  assert.equal(13700 - 633, 13067);
});
