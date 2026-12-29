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
  isNonOfferingTitle: (title: string, externalUrl?: string) => boolean;
  isExpiredDatedListing: (
    title: string,
    externalUrl?: string,
    now?: Date
  ) => boolean;
  isListingPubliclyValid: (
    item: { title: string; externalUrl?: string; status?: string },
    now?: Date
  ) => boolean;
  normalizeSpotsLabel: (label?: string) => string;
}>("src/lib/listingHygiene.ts");

const DEC_29_2026 = new Date("2026-12-29T18:00:00Z");

test("isExpiredDatedListing catches past single-date events while keeping active ranges and upcoming dates", () => {
  assert.equal(
    hygiene.isExpiredDatedListing(
      "Villanova Cheerleading Alumni Performance Registration (October 24th)",
      "https://docs.google.com/forms/d/e/example",
      DEC_29_2026
    ),
    true
  );
  assert.equal(
    hygiene.isExpiredDatedListing(
      "Villanova Cheerleading College Prep Clinic Registration (November 8th)",
      "https://docs.google.com/forms/d/e/example",
      DEC_29_2026
    ),
    true
  );
  assert.equal(
    hygiene.isExpiredDatedListing(
      "Nov 1st, OU Pom Clinic Registration",
      "https://www.cognitoforms.com/UniversityOfOklahomaSpiritProgram/OUPomDanceClinicRegistrationNovember12026",
      DEC_29_2026
    ),
    true
  );

  // Active cross-year range & upcoming January event must stay visible
  assert.equal(
    hygiene.isExpiredDatedListing(
      "COED STUNT TRAINING SUNDAY 11:00AM 45 MIN NOVEMBER 29-JANUARY 9",
      "https://portal.iclasspro.com/ptda1/class-details/1831",
      DEC_29_2026
    ),
    false
  );
  assert.equal(
    hygiene.isExpiredDatedListing(
      "HANDSPRING SKILLS FRIDAY 1:00-2:00 JANUARY 1",
      "https://portal.iclasspro.com/ptda1/class-details/1854",
      DEC_29_2026
    ),
    false
  );

  // Multi-year season titles are NOT expired dates
  assert.equal(
    hygiene.isExpiredDatedListing(
      "2026 - 2027 STINGRAY ALLSTARS NJ - SHOW TEAM INTRO TO CHEER",
      undefined,
      DEC_29_2026
    ),
    false
  );
});

test("isNonOfferingTitle filters standalone waivers and tryout materials without blocking clinics", () => {
  assert.equal(hygiene.isNonOfferingTitle("Tryout Liability Waiver"), true);
  assert.equal(
    hygiene.isNonOfferingTitle("USF All-Girl Fight Song (back) - 2026 Tryout Material"),
    true
  );
  assert.equal(hygiene.isNonOfferingTitle("2027-2028 Cheer Tryout Information"), true);
  assert.equal(hygiene.isNonOfferingTitle("SEU Cheer Tryout Info"), true);

  // Real clinics/combines/try-out prep clinics remain visible
  assert.equal(
    hygiene.isNonOfferingTitle("Penn State Cheerleading College Prep Clinics & Tryouts"),
    false
  );
  assert.equal(hygiene.isNonOfferingTitle("College Prep Stunt Clinics"), false);
  assert.equal(hygiene.isNonOfferingTitle("Sunshine College Combine"), false);
});

test("normalizeSpotsLabel fixes singular grammar", () => {
  assert.equal(hygiene.normalizeSpotsLabel("1 spots open"), "1 spot open");
  assert.equal(hygiene.normalizeSpotsLabel("2 spots open"), "2 spots open");
  assert.equal(hygiene.normalizeSpotsLabel("See iClassPro"), "See iClassPro");
  assert.equal(hygiene.normalizeSpotsLabel(undefined), "");
});
