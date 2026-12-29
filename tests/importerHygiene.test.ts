import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, "..");

function loadTsModule<T>(relPath: string): T {
  const fullPath = path.join(ROOT, relPath);
  const source = fs.readFileSync(fullPath, "utf-8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });
  const mod: { exports: Record<string, unknown> } = { exports: {} };
  const fn = new Function("exports", "require", "module", transpiled.outputText);
  fn(mod.exports, require, mod);
  return mod.exports as T;
}

const hygiene = loadTsModule<{
  normalizeStreetAddressKey: (
    address?: string,
    city?: string,
    state?: string
  ) => string;
  looksLikeUrlDerivedGymName: (name?: string) => boolean;
  cleanDerivedGymName: (rawName: string, sourceUrl?: string) => string;
}>("src/lib/importerHygiene.ts");

test("normalizeStreetAddressKey matches identical street addresses and ignores city-only entries", () => {
  const freehold1 = hygiene.normalizeStreetAddressKey(
    "600 Business Park Dr., Freehold, NJ 07728",
    "Freehold",
    "NJ"
  );
  const freehold2 = hygiene.normalizeStreetAddressKey(
    "600 Business Park Drive, Freehold, NJ 07728",
    "Freehold",
    "NJ"
  );
  assert.ok(freehold1.length > 0);
  assert.equal(freehold1, freehold2);

  const eb1 = hygiene.normalizeStreetAddressKey(
    "6 Alvin Ct., East Brunswick, NJ 08816",
    "New Brunswick",
    "NJ"
  );
  const eb2 = hygiene.normalizeStreetAddressKey(
    "6 Alvin Court, East Brunswick, NJ 08816",
    "East Brunswick",
    "NJ"
  );
  assert.equal(eb1, eb2);

  // City-only or placeholder addresses must return "" so distinct gyms never falsely collide
  assert.equal(hygiene.normalizeStreetAddressKey("Mahwah, NJ", "Mahwah", "NJ"), "");
  assert.equal(
    hygiene.normalizeStreetAddressKey("United States, US", "United States", "US"),
    ""
  );
  assert.equal(hygiene.normalizeStreetAddressKey("", "Freehold", "NJ"), "");
});

test("looksLikeUrlDerivedGymName flags URL-derived slugs without flagging clean gym names", () => {
  assert.equal(hygiene.looksLikeUrlDerivedGymName("Allstarathleticcenter Blank 14"), true);
  assert.equal(hygiene.looksLikeUrlDerivedGymName("Dreamchasersgym Fallschedule2026"), true);
  assert.equal(hygiene.looksLikeUrlDerivedGymName("Centraljerseyallstars"), true);
  assert.equal(hygiene.looksLikeUrlDerivedGymName("Umdgc 2627SYGymTumPar.Pdf"), true);

  assert.equal(hygiene.looksLikeUrlDerivedGymName("NJ Premier Allstars"), false);
  assert.equal(
    hygiene.looksLikeUrlDerivedGymName("The Stingray Allstars New Jersey"),
    false
  );
  assert.equal(hygiene.looksLikeUrlDerivedGymName("All Star One"), false);
  assert.equal(hygiene.looksLikeUrlDerivedGymName("TSC All Stars"), false);
  assert.equal(hygiene.looksLikeUrlDerivedGymName("NFINITE All Stars"), false);
  assert.equal(
    hygiene.looksLikeUrlDerivedGymName(
      "UMDGC - Upper Merion Dance & Gymnastics Center"
    ),
    false
  );
});

test("cleanDerivedGymName cleans URL slugs and leaves clean names untouched", () => {
  assert.equal(
    hygiene.cleanDerivedGymName("Allstarathleticcenter Blank 14"),
    "All Star Athletic Center"
  );
  assert.equal(
    hygiene.cleanDerivedGymName("Dreamchasersgym Fallschedule2026"),
    "Dream Chasers Gym"
  );
  assert.equal(
    hygiene.cleanDerivedGymName("Centraljerseyallstars"),
    "Central Jersey All Stars"
  );
  assert.equal(
    hygiene.cleanDerivedGymName("NJ Premier Allstars"),
    "NJ Premier Allstars"
  );
  assert.equal(hygiene.cleanDerivedGymName("Force Athletics"), "Force Athletics");
});
