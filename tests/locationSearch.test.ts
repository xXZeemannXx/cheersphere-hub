import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";
import type { SkillCategory } from "../src/lib/types";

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

    const fn = new Function(
      "exports",
      "require",
      "module",
      transpiled.outputText
    );
    fn(mod.exports, localRequire, mod);
    return mod;
  }

  return compile(fullPath).exports as T;
}

type ParsedSearchQuery =
  | { kind: "empty" }
  | {
      kind: "location";
      raw: string;
      city: string | null;
      state: string | null;
      zip: string | null;
      hasComma: boolean;
    }
  | { kind: "text"; raw: string; normalized: string; tokens: string[] };

const locMod = loadTsModule<{
  parseSearchQuery: (q?: string) => ParsedSearchQuery;
  matchesLocationOrTextQuery: (
    parsed: ParsedSearchQuery,
    candidate: {
      city?: string;
      state?: string;
      zip?: string;
      address?: string;
      county?: string;
      gymName?: string;
      extraText?: string[];
    }
  ) => boolean;
  isMappedPartnerSourceId: (sourceId: string) => boolean;
  getCanonicalLocationId: (id: string) => string;
  matchesExactLocationId: (a: string, b: string) => boolean;
  matchesSkillCategory: (
    candidate: {
      category?: string;
      title?: string;
      gymName?: string;
      scheduleNote?: string;
    },
    selectedCategory: string
  ) => boolean;
  RELATED_SKILL_CATEGORIES: Record<SkillCategory, SkillCategory[]>;
}>("src/lib/locationSearch.ts");

const NATIVE_NJ_PREMIER = {
  gymName: "NJ Premier Allstars",
  city: "Morganville",
  state: "NJ",
  zip: "07751",
  address: "1500 Campus Dr, Morganville, NJ 07751",
  county: "Monmouth County",
};

const SYNCED_NJ_PREMIER = {
  gymName: "NJ Premier Allstars",
  city: "Morganville",
  state: "NJ",
  address: "1500 Campus Dr, Morganville, NJ 07751",
  extraText: ["30 Minute Tumbling Private — Coach Mike", "Tumbling", "Private Lesson"],
};

const SYNCED_STINGRAY = {
  gymName: "The Stingray Allstars New Jersey",
  city: "Southampton Township",
  state: "NJ",
  address: "133 Eayrestown Rd Ste A-D, Southampton Township, NJ 08088",
  extraText: ["LEVEL 1 & 2 TUMBLING", "Tumbling", "Class & Team"],
};

const SYNCED_WORLD_CUP_FREEHOLD = {
  gymName: "World Cup All Stars Freehold",
  city: "Freehold",
  state: "NJ",
  address: "600 Business Park Dr, Freehold, NJ 07728",
  extraText: ["Tumbling"],
};

const SYNCED_WORLD_CUP_SCRANTON = {
  gymName: "World Cup Scranton",
  city: "Olyphant",
  state: "PA",
  address: "Olyphant, PA",
  extraText: ["Tumbling"],
};

const SYNCED_TAMPA_FL = {
  gymName: "CheerForward Athletics (Traveling Clinics & Combines)",
  city: "Tampa",
  state: "FL",
  address: "Tampa, FL · Texas · New York (Traveling Clinics)",
  extraText: ["College Prep Clinic", "Tumbling"],
};

test("city, city+state, state, and ZIP searches match both native and synced NJ Premier offerings", () => {
  for (const q of [
    "Morganville",
    "Morganville, NJ",
    "Morganville NJ",
    "Morganville, New Jersey",
    "07751",
    "07751-1234",
    "Morganville, NJ 07751",
  ]) {
    const parsed = locMod.parseSearchQuery(q);
    assert.equal(
      locMod.matchesLocationOrTextQuery(parsed, NATIVE_NJ_PREMIER),
      true,
      `Expected query "${q}" to match native NJ Premier`
    );
    assert.equal(
      locMod.matchesLocationOrTextQuery(parsed, SYNCED_NJ_PREMIER),
      true,
      `Expected query "${q}" to match synced NJ Premier`
    );
    assert.equal(
      locMod.matchesLocationOrTextQuery(parsed, SYNCED_STINGRAY),
      false,
      `Expected query "${q}" to exclude Stingray NJ`
    );
    assert.equal(
      locMod.matchesLocationOrTextQuery(parsed, SYNCED_WORLD_CUP_FREEHOLD),
      false,
      `Expected query "${q}" to exclude World Cup Freehold`
    );
  }
});

test("state abbreviations and full names match strictly without false positives", () => {
  const nj = locMod.parseSearchQuery("NJ");
  assert.equal(locMod.matchesLocationOrTextQuery(nj, SYNCED_NJ_PREMIER), true);
  assert.equal(locMod.matchesLocationOrTextQuery(nj, SYNCED_WORLD_CUP_SCRANTON), false);

  const fullNj = locMod.parseSearchQuery("New Jersey");
  assert.equal(locMod.matchesLocationOrTextQuery(fullNj, SYNCED_STINGRAY), true);
  assert.equal(locMod.matchesLocationOrTextQuery(fullNj, SYNCED_TAMPA_FL), false);

  const pa = locMod.parseSearchQuery("PA");
  assert.equal(locMod.matchesLocationOrTextQuery(pa, SYNCED_WORLD_CUP_SCRANTON), true);
  assert.equal(
    locMod.matchesLocationOrTextQuery(pa, SYNCED_TAMPA_FL),
    false,
    "PA must not false-match Tampa or Prep"
  );
  assert.equal(locMod.matchesLocationOrTextQuery(pa, SYNCED_NJ_PREMIER), false);

  // Lowercase ambiguous state code in free text must NOT parse as Indiana
  const allIn = locMod.parseSearchQuery("all in");
  assert.equal(allIn.kind, "text");
});

test("exact gym-ID matching never leaks other World Cup branches", () => {
  assert.equal(locMod.isMappedPartnerSourceId("src_nj_premier_acuity"), true);
  assert.equal(locMod.isMappedPartnerSourceId("src_stingray_iclasspro"), true);
  assert.equal(locMod.isMappedPartnerSourceId("src_1797016282305_ycvb"), true);
  assert.equal(locMod.isMappedPartnerSourceId("src_1797015537366_z5rr"), false); // Mahwah
  assert.equal(locMod.isMappedPartnerSourceId("src_1797015664426_lut3"), false); // New Brunswick
  assert.equal(locMod.isMappedPartnerSourceId("src_1797016319201_rhap"), false); // Scranton

  assert.equal(
    locMod.matchesExactLocationId("world-cup-freehold", "world-cup-freehold"),
    true
  );
  assert.equal(
    locMod.matchesExactLocationId("world-cup-freehold", "src_1797016282305_ycvb"),
    true
  );
  assert.equal(
    locMod.matchesExactLocationId("world-cup-freehold", "src_1797015537366_z5rr"),
    false,
    "world-cup-freehold must not match World Cup Mahwah"
  );
  assert.equal(
    locMod.matchesExactLocationId("world-cup-freehold", "src_1797015664426_lut3"),
    false,
    "world-cup-freehold must not match World Cup New Brunswick"
  );
  assert.equal(
    locMod.matchesExactLocationId("world-cup-freehold", "src_1797016319201_rhap"),
    false,
    "world-cup-freehold must not match World Cup Scranton"
  );

  assert.equal(
    locMod.matchesExactLocationId("nj-premier-allstars", "src_nj_premier_acuity"),
    true
  );
  assert.equal(
    locMod.matchesExactLocationId("nj-premier-allstars", "src_stingray_iclasspro"),
    false
  );
  assert.equal(
    locMod.getCanonicalLocationId("src_stingray_iclasspro"),
    "stingray-allstars-nj"
  );
});

test("category matching accurately surfaces Jumps and All-Girl listings while keeping Acro clean", () => {
  assert.equal(
    locMod.matchesSkillCategory(
      { category: "Flyer Training", title: "JUMP / FLEX MONDAY 5:45PM 45MIN" },
      "Jumps"
    ),
    true
  );
  assert.equal(
    locMod.matchesSkillCategory(
      { category: "Flyer Training", title: "30 Minute Flyer Stretch or Jump Private" },
      "Jumps"
    ),
    true
  );
  assert.equal(
    locMod.matchesSkillCategory(
      { category: "Flyer Training", title: "30 Minute Flyer Stretch or Jump Private" },
      "Flyer Training"
    ),
    true
  );

  assert.equal(
    locMod.matchesSkillCategory(
      {
        category: "Tumbling",
        title: "USF All-Girl Fight Song (back) - 2026 Tryout Material",
        gymName: "USF All-Girl Cheerleading",
      },
      "All-Girl & Group Stunting"
    ),
    true
  );
  assert.equal(
    locMod.matchesSkillCategory(
      {
        category: "Coed Stunting",
        title: "Alabama Crimson Tide Coed & All-Girl Cheer Clinics",
      },
      "All-Girl & Group Stunting"
    ),
    true
  );
  assert.equal(
    locMod.matchesSkillCategory(
      {
        category: "Strength & College Prep",
        title: "Delaware Coed & All-Girl College Prep Clinics",
      },
      "All-Girl & Group Stunting"
    ),
    true
  );
  assert.equal(
    locMod.matchesSkillCategory(
      { category: "Tumbling", title: "Baskets & Dismounts (Tampa)" },
      "All-Girl & Group Stunting"
    ),
    true
  );

  assert.equal(
    locMod.matchesSkillCategory(
      { category: "Tumbling", title: "LEVEL 1 & 2 TUMBLING" },
      "Acro"
    ),
    false
  );
  assert.deepEqual(locMod.RELATED_SKILL_CATEGORIES.Acro, [
    "Tumbling",
    "Flyer Training",
    "Jumps",
  ]);
});
