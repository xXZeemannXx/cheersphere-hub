# CheerSphere Hub — Project Guide & Agent Rules

## 1. High-Impact Project Map
- **Active Repo Root:** `/Users/sorriv/.gemini/antigravity/scratch/cheersphere-hub` (do not touch `../cheersphere` v1).
- **Production Domain:** `https://www.cheersphere.net` (PWA-enabled, iOS standalone safe-area aware).
- **Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Supabase (Auth + Postgres), Lucide Icons.
- **Node/npm Path (macOS):** Prefix commands with `PATH=/usr/local/bin:$PATH /usr/local/bin/npm`.
- **Deploy Flow:** Push to `main` on `github.com/xXZeemannXx/cheersphere-hub` → `.github/workflows/deploy.yml` builds and deploys to Vercel production (~60s). Always run `npm run build` locally before pushing.

### Key Paths
- `src/app/page.tsx` — Homepage (Hero search, 2x2 skill grid with `public/skills/*.png` watermarks).
- `src/app/browse/page.tsx` + `src/components/BrowseCatalog.tsx` — Explore coaches, gyms, classes & clinics.
- `src/app/book/page.tsx` + `src/components/BookingWizard.tsx` — Native direct-to-coach booking flow (no platform fees).
- `src/app/events/[slug]/page.tsx` + `src/components/PopUpEventClient.tsx` — Multi-coach Pop-Up Clinics & Travel Trips (1-on-1, Small-Group, General Admission).
- `src/app/dashboard/page.tsx` + `src/components/CoachPopUpEventsTab.tsx` — Admin Hub & Coach Hub (Bookings, Lessons, Availability, Pop-Up Events + Clinic Roster, Profile/Payments).
- `src/app/importer/page.tsx` + `src/lib/importer.ts` — Auto-Importer (iClassPro live API + `/locations`, Linktree, plain-text gym pages, multi-link sources, missing-address review hold).
- `src/app/account/page.tsx`, `src/app/bookings/page.tsx`, `src/app/booking/[id]/page.tsx` — Parent/Coach auth, self-service booking lookup (`code` + `email`), receipt & cancel.
- `src/components/MobileBottomNav.tsx` & `src/components/PageTransition.tsx` — Mobile bottom tab bar & flicker-free top loading bar.
- `src/lib/supabaseDb.ts`, `src/lib/serverAuth.ts`, `src/lib/authFetch.ts`, `src/lib/availability.ts`, `src/lib/types.ts` — Core DB, auth, scheduling & type definitions.

### Supabase Schema Overview (Postgres + RLS Enabled)
- Tables: `coaches`, `bookings`, `popup_events`, `gym_sources`, `imported_listings`, `submissions`, `app_analytics`, `profiles`, `locations`.
- Primary entities store structured fields + a `data` JSONB payload (`src/lib/supabaseDb.ts`). Health check: `GET /api/health`.
- Calendar feed `GET /api/coaches/[id]/calendar.ics` reads live Supabase bookings (`dbListBookings`) and strips family PII (email, phone, notes, athlete last name).

### RBAC & Security Rules (Strict Server-Side Enforcement)
- **Admins:** Identified via `isOwnerAdminEmail()` in `src/lib/admin.ts` (full access to Admin Hub, Importer, all bookings/coaches).
- **Coaches:** Authenticated via Supabase Bearer JWT (`authFetch` → `verifyRequestUser`). May view/manage only their own assigned bookings, profile, schedule, and Pop-Up Events they host or co-coach.
- **Clinic Roster (`GET /api/bookings?eventId=...`):** Allowed only for Admins, Event Host, or participating Co-Coaches (`401`/`403` otherwise); co-coaches do not see parent email/phone on other coaches' athletes.
- **Families / Guests:** Authenticated families see only bookings matching their verified JWT email. Guest self-service lookup/view/cancel requires **both** `confirmationCode` AND matching `contactEmail`. Public pages (`/browse`) must never call `/api/bookings`.

### Critical Conventions
- Direct-to-coach payments only (Venmo/Zelle/Cash; no online booking fees).
- Use `GymPicker` (`src/components/GymPicker.tsx`) for gym selection with duplicate-gym protection.
- Keep `input`/`select`/`textarea` at `16px` on mobile (prevents iOS Safari auto-zoom) and preserve `.pwa-tile-safe` bottom-bar clearance.
- Never add `key={pathname}` or `opacity: 0` route mount animations (causes mobile navigation flicker).
- Never commit secrets or `.env*` files.

---

## 2. Strict Token & Context Efficiency Rules
- **Targeted File Reads:** Never read an entire file >200 lines when only one function/section is needed; locate line numbers first and read targeted ranges.
- **No Unsolicited Exploration:** Inspect only files named in the prompt or needed to resolve an immediate import/type error. Never scan the repo to check style.
- **Scoped Edits Only:** Change only what is requested; do not refactor adjacent code or comments.
- **Compact Terminal Output:** Filter/pipe verbose logs (e.g., show only failing lines or `| tail -n 30`). Never dump full install logs or large diffs.
- **Zero-Fluff Replies:** Answer in concise bullet points; do not restate prompts or summarize diffs visible in the editor.
- **Stop & Ask:** If a task requires touching >3 unlisted files or changing architecture, list proposed files in <5 lines and wait for approval before reading or editing.
