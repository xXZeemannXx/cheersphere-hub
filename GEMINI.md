# CheerSphere Hub — Project Guide & Agent Rules

## 1. Project Identity, Stack & Commands
- **Active Repo Root:** `/Users/sorriv/.gemini/antigravity/scratch/cheersphere-hub`
- **Production URL:** `https://www.cheersphere.net` (PWA-enabled, iOS standalone safe-area aware)
- **GitHub Repo:** `github.com/xXZeemannXx/cheersphere-hub` (`main`)
- **Supabase Project:** `cheersphere-prod` (`pafuqlypqvivmsmlsump`)
- **Stripe Account:** `acct_1UlCzvBDR3bI7b8b`
- **Support Email:** `cheerspheresupport@gmail.com`
- **Pilot Pro Coaches (`pro_override = true`):** Zach LeMunyon (`zachjlemunyon@gmail.com`), Antonella Rinaldo, Theodore Barr
- **Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Leaflet, Supabase (Auth + Postgres + RLS), Stripe Connect & Billing, Resend, Lucide Icons.
- **Node/npm Path (macOS):** Prefix commands with `PATH=/usr/local/bin:$PATH /usr/local/bin/npm` (and `/usr/local/bin/npx`).

### Verification Commands (Run Before Pushing)
- `npm test` — 15 unit tests (`tests/pricing.test.ts`, `tests/locationSearch.test.ts`, `tests/listingHygiene.test.ts`, `tests/importerHygiene.test.ts`)
- `npx tsc --noEmit --incremental false` — strict TypeScript check
- `npm run build` — production Next.js build
- **Do NOT run `npm run lint`:** there is no ESLint config in this repo, so `next lint` prompts interactively.

### GitHub Actions (`.github/workflows/`)
- `ci.yml` — runs `npm test`, `tsc --noEmit`, and `npm run build` on push/PR to `main`.
- `deploy.yml` — builds and deploys `main` to Vercel production (~60s).
- `email-reminders.yml` — triggers Resend lesson reminders via `/api/cron/reminders`.
- `site-health.yml` — runs Mondays 13:00 UTC → `POST /api/cron/site-health` (`CRON_SECRET`), emails `OWNER_ADMIN_EMAILS` only when issues > 0.

## 2. Key Paths & Single-Source-of-Truth Modules
- **Public Routes:**
  - `src/app/page.tsx` — Homepage (Hero search, 2×2 skill grid).
  - `src/app/browse/page.tsx` + `src/components/BrowseCatalog.tsx` — Explore catalog (map-first default).
  - `src/app/gyms/page.tsx` + `src/components/GymsDirectory.tsx` — Gyms & partner directory.
  - `src/app/coaches/page.tsx` & `src/app/coaches/[slug]/page.tsx` (`generateMetadata`).
  - `src/app/book/page.tsx` + `src/components/BookingWizard.tsx` — Booking flow (Reservation Summary stays empty until a lesson is chosen).
  - `src/app/events/[slug]/page.tsx` + `src/components/PopUpEventClient.tsx` — Multi-coach Pop-Up Clinics & travel trips.
  - `src/app/terms/page.tsx`, `src/app/privacy/page.tsx`, `src/app/cancellation-policy/page.tsx` — Stripe-compliant legal & policy pages.
  - `src/app/account/page.tsx`, `src/app/bookings/page.tsx`, `src/app/booking/[id]/page.tsx` — Auth, self-service lookup (`code` + `email`), receipt & cancel.
  - `src/app/robots.ts`, `src/app/sitemap.ts`, `next.config.ts` (`htmlLimitedBots: /.*/`, security headers, `Content-Security-Policy-Report-Only`).
- **Coach & Admin Hub:**
  - `src/app/dashboard/page.tsx` + `src/components/CoachPopUpEventsTab.tsx` — Desktop horizontal tabs / mobile 2×2 nav card grid, Admin coach switcher in top title, Free vs. Pro views, Stripe Connect payouts/calculator, billing portal, Resend toggles.
  - `src/app/importer/page.tsx` + `src/lib/importer.ts` + `src/app/api/importer/**` — Auto-importer (iClassPro, Linktree, plain-text gym pages, bulk ingest).
- **Single-Source-of-Truth Modules (`src/lib/`):**
  - `policies.ts` — **All** payment, fee, and cancellation copy; never hardcode policy text elsewhere.
  - `pricing.ts` — **All** advertised `"From"` / `"+"` starting prices (computed from live Supabase data via `toPublicCoach()` in `supabaseDb.ts`; `+` only when `maxCents > minCents`).
  - `locationSearch.ts` — City, city+state, state, ZIP, exact gym-ID filtering (`PARTNER_LOCATION_SOURCE_IDS`), and skill-category/related-skill matching (never use prefix matching on gym names).
  - `listingHygiene.ts` & `importerHygiene.ts` — Expired-event & waiver/tryout filtering, normalized street-address deduplication, URL-derived gym name cleanup, `"1 spot open"` grammar normalization.
  - `coachTier.ts` — Server-side `isProCoach(coach)` gate (`plan_tier === 'pro' || pro_override === true`).
  - Core infra: `stripe.ts`, `email.ts`, `emailTemplates.ts`, `supabaseDb.ts`, `serverAuth.ts`, `authFetch.ts`, `admin.ts`, `availability.ts`, `icsBusy.ts`, `catalogQuery.ts`, `types.ts`.

## 3. Confirmed Business Rules & Policies
- **Coach Pro:** `$10/month` (`plan_tier: 'free' | 'pro'`; `pro_override` grants complimentary Pro). Basic scheduling and Direct Pay stay free. Never show Pro upsells on public parent-facing pages.
- **Payments & Fees:** Both Stripe online checkout (card/Apple Pay) and Direct Pay (Venmo/Zelle/Cash) are supported. Parents pay **no booking fee**. Coaches pay Stripe fees (`2.9% + $0.30`) + CheerSphere's `1.5%` booking fee on online bookings.
- **Cancellation & Refunds:** Uniform policy across all coaches — no refunds or credits on parent cancellations or no-shows; full refund if the coach cancels, the lesson cannot take place, or a refund is otherwise required (coaches may agree to reschedule instead). On refunds, CheerSphere refunds its `1.5%` fee proportionally and the coach covers the original Stripe fee.
- **Booking:** Instant booking with full upfront payment for online checkout; coaches set their own minimum booking notice and personal `.ics` conflict blocking.

## 4. Supabase Schema & RBAC Guardrails
- **Tables (Postgres + RLS):** `coaches` (`plan_tier`, `pro_override`, `stripe_*`), `bookings` (`accepted_cancellation_policy_at`), `popup_events`, `gym_sources`, `imported_listings`, `submissions`, `app_analytics`, `profiles`, `locations`, `lesson_credits` (legacy/unused under current no-credit policy).
- **Health Endpoints:** `GET /api/health`, `POST /api/cron/site-health`.
- **Server-Side RBAC:**
  - **Admins:** Verified via `isOwnerAdminEmail()` in `src/lib/admin.ts`.
  - **Coaches:** Supabase Bearer JWT (`authFetch` → `verifyRequestUser`); Pro routes enforce `isProCoach(coach)`.
  - **Clinic Roster (`GET /api/bookings?eventId=...`):** Admin, Event Host, or participating Co-Coaches only (`401`/`403` otherwise); never leak other coaches' parent email/phone.
  - **Families / Guests:** JWT email match, or both `confirmationCode` + `contactEmail`. Public pages (`/browse`) must never call `/api/bookings`.
  - **Calendar Feed:** `GET /api/coaches/[id]/calendar.ics` strips family PII (email, phone, notes, athlete last name).

## 5. UI, Accessibility, Testing & Git Guardrails
- **Accessibility:** Pair every visible form label with matching `htmlFor`/`id`; keep text contrast ≥ 4.5:1 (avoid `text-slate-400` on light surfaces); keep mobile footer links ≥ 24px tall.
- **Mobile & PWA:** Keep `input`/`select`/`textarea` at `16px` on mobile (prevents iOS auto-zoom); preserve `.pwa-tile-safe` clearance; zero horizontal overflow at `375px`/`390px`; never add `key={pathname}` or `opacity: 0` route mount animations; use `GymPicker` for gym selection.
- **Tests:** `tests/*.test.ts` use `typescript.transpileModule` helpers instead of direct `.ts` extension imports so `tsc --noEmit` stays clean.
- **Live QA & Git Hygiene:** Never submit real forms, bookings, or payments on `https://www.cheersphere.net`. Never commit secrets, `.env*`, `.data/`, or `tsconfig.tsbuildinfo`.

## 6. Strict Token & Context Efficiency Rules
- **Targeted File Reads:** Never read an entire file >200 lines when only one function/section is needed; locate line numbers first and read targeted ranges.
- **No Unsolicited Exploration:** Inspect only files named in the prompt or needed to resolve an immediate import/type error. Never scan the repo to check style.
- **Scoped Edits Only:** Change only what is requested; do not refactor adjacent code or comments.
- **Compact Terminal Output:** Filter/pipe verbose logs (e.g., show only failing lines or `| tail -n 30`). Never dump full install logs or large diffs.
- **Zero-Fluff Replies:** Answer in concise bullet points; do not restate prompts or summarize diffs visible in the editor.
- **Stop & Ask:** If a task requires touching >3 unlisted files or changing architecture, list proposed files in <5 lines and wait for approval before reading or editing.
