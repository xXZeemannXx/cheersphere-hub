import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import { OWNER_ADMIN_EMAILS } from "@/lib/admin";
import {
  dbListCoaches,
  dbListGymSources,
  dbListImportedListings,
  getServicesForCoach,
} from "@/lib/supabaseDb";
import {
  looksLikeUrlDerivedGymName,
  normalizeStreetAddressKey,
} from "@/lib/importerHygiene";
import {
  isExpiredDatedListing,
  isNonOfferingTitle,
} from "@/lib/listingHygiene";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_URLS_TO_CHECK = 40;
const LINK_CONCURRENCY = 6;
const LINK_TIMEOUT_MS = 7000;
const USER_AGENT =
  "Mozilla/5.0 (compatible; CheerSphereHealthCheck/1.0; +https://www.cheersphere.net)";

async function authorizeCron(request: NextRequest): Promise<boolean> {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization") || "";
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true;
  }
  const auth = await verifyRequestUser(request);
  return auth.ok && auth.isAdmin;
}

interface LinkCheckResult {
  url: string;
  label: string;
  status: number | null;
  error?: string;
}

async function checkSingleUrl(
  url: string,
  label: string
): Promise<{ kind: "ok" | "broken" | "bot_blocked"; result: LinkCheckResult }> {
  const attempt = async (method: "HEAD" | "GET") => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LINK_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method,
        redirect: "follow",
        signal: controller.signal,
        headers: { "User-Agent": USER_AGENT },
      });
      return res;
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let res = await attempt("HEAD");
    if (res.status === 405 || res.status === 501 || res.status === 403) {
      res = await attempt("GET");
    }

    if (res.status === 403) {
      return {
        kind: "bot_blocked",
        result: { url, label, status: res.status },
      };
    }

    if (res.status === 404 || res.status === 410 || res.status >= 500) {
      return {
        kind: "broken",
        result: { url, label, status: res.status },
      };
    }

    return { kind: "ok", result: { url, label, status: res.status } };
  } catch (err) {
    return {
      kind: "broken",
      result: {
        url,
        label,
        status: null,
        error: err instanceof Error ? err.message : "Network error",
      },
    };
  }
}

async function checkUrlsConcurrently(
  entries: { url: string; label: string }[]
): Promise<{ broken: LinkCheckResult[]; botBlocked: LinkCheckResult[] }> {
  const broken: LinkCheckResult[] = [];
  const botBlocked: LinkCheckResult[] = [];

  for (let i = 0; i < entries.length; i += LINK_CONCURRENCY) {
    const batch = entries.slice(i, i + LINK_CONCURRENCY);
    const results = await Promise.all(
      batch.map((e) => checkSingleUrl(e.url, e.label))
    );
    for (const r of results) {
      if (r.kind === "broken") broken.push(r.result);
      else if (r.kind === "bot_blocked") botBlocked.push(r.result);
    }
  }
  return { broken, botBlocked };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderAlertHtml(params: {
  checkedAt: string;
  totalIssues: number;
  duplicateAddresses: { addressKey: string; gyms: string[] }[];
  messyGymNames: { id: string; gymName: string }[];
  staleListings: { id: string; gymName: string; title: string; reason: string }[];
  pricingIssues: { coachName: string; serviceTitle: string; reason: string }[];
  brokenLinks: LinkCheckResult[];
  botBlockedLinks: LinkCheckResult[];
}): string {
  const section = (title: string, items: string[]) =>
    items.length === 0
      ? ""
      : `<h3 style="margin:18px 0 6px;font-size:14px;color:#0f172a;">${escapeHtml(title)} (${items.length})</h3>
         <ul style="margin:0;padding-left:18px;font-size:13px;color:#334155;line-height:1.5;">
           ${items.map((item) => `<li>${item}</li>`).join("")}
         </ul>`;

  return `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:640px;margin:0 auto;padding:24px;background:#f8fafc;color:#0f172a;">
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;">
        <p style="margin:0;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#2563eb;">CheerSphere Weekly Site Health Check</p>
        <h2 style="margin:6px 0 4px;font-size:20px;">${
          params.totalIssues === 0
            ? "All clear — 0 issues found"
            : `${params.totalIssues} issue${params.totalIssues === 1 ? "" : "s"} need attention`
        }</h2>
        <p style="margin:0 0 12px;font-size:12px;color:#64748b;">Checked ${escapeHtml(params.checkedAt)}</p>
        ${section(
          "Broken External Links",
          params.brokenLinks.map(
            (l) =>
              `<strong>${escapeHtml(l.label)}</strong>: <a href="${escapeHtml(l.url)}">${escapeHtml(l.url)}</a> (${l.status ?? escapeHtml(l.error || "error")})`
          )
        )}
        ${section(
          "Duplicate Active Gym Addresses",
          params.duplicateAddresses.map(
            (d) =>
              `<code>${escapeHtml(d.addressKey)}</code> → ${d.gyms.map(escapeHtml).join(", ")}`
          )
        )}
        ${section(
          "URL-Derived / Messy Gym Names",
          params.messyGymNames.map(
            (m) => `<strong>${escapeHtml(m.gymName)}</strong> (<code>${escapeHtml(m.id)}</code>)`
          )
        )}
        ${section(
          "Expired or Non-Offering Published Listings",
          params.staleListings.map(
            (s) =>
              `<strong>${escapeHtml(s.gymName)}</strong>: ${escapeHtml(s.title)} — ${escapeHtml(s.reason)}`
          )
        )}
        ${section(
          "Coach Pricing Integrity Issues",
          params.pricingIssues.map(
            (p) =>
              `<strong>${escapeHtml(p.coachName)}</strong>: ${escapeHtml(p.serviceTitle)} — ${escapeHtml(p.reason)}`
          )
        )}
        ${section(
          "Bot-Blocked Warnings (403, non-fatal)",
          params.botBlockedLinks.map(
            (l) => `${escapeHtml(l.label)}: ${escapeHtml(l.url)}`
          )
        )}
      </div>
    </div>
  `;
}

async function runSiteHealth(dryRun: boolean, forceEmail: boolean) {
  const checkedAt = new Date().toISOString();
  const [sources, publishedListings, coaches] = await Promise.all([
    dbListGymSources(),
    dbListImportedListings(true),
    dbListCoaches(),
  ]);

  const activePublicSources = sources.filter(
    (s) =>
      s.status === "active" &&
      s.city &&
      s.city.trim().toLowerCase() !== "united states" &&
      s.state &&
      s.state.trim().toUpperCase() !== "US"
  );

  // 1. Duplicate active gym addresses
  const byAddress = new Map<string, string[]>();
  for (const s of activePublicSources) {
    const key = normalizeStreetAddressKey(s.address, s.city, s.state);
    if (!key) continue;
    const list = byAddress.get(key) || [];
    list.push(`${s.gymName} (${s.id})`);
    byAddress.set(key, list);
  }
  const duplicateAddresses = Array.from(byAddress.entries())
    .filter(([, gyms]) => gyms.length >= 2)
    .map(([addressKey, gyms]) => ({ addressKey, gyms }));

  // 2. Messy / URL-derived active gym names
  const messyGymNames = activePublicSources
    .filter((s) => looksLikeUrlDerivedGymName(s.gymName))
    .map((s) => ({ id: s.id, gymName: s.gymName }));

  // 3. Expired or non-offering published listings
  const now = new Date();
  const staleListings: {
    id: string;
    gymName: string;
    title: string;
    reason: string;
  }[] = [];
  for (const l of publishedListings) {
    if (isNonOfferingTitle(l.title, l.externalUrl)) {
      staleListings.push({
        id: l.id,
        gymName: l.gymName,
        title: l.title,
        reason: "non-offering (waiver / tryout material)",
      });
    } else if (isExpiredDatedListing(l.title, l.externalUrl, now)) {
      staleListings.push({
        id: l.id,
        gymName: l.gymName,
        title: l.title,
        reason: "expired date",
      });
    }
  }

  // 4. Coach pricing integrity
  const pricingIssues: {
    coachName: string;
    serviceTitle: string;
    reason: string;
  }[] = [];
  for (const coach of coaches) {
    const svcs = getServicesForCoach(coach);
    for (const svc of svcs) {
      if (!Array.isArray(svc.options) || svc.options.length === 0) {
        pricingIssues.push({
          coachName: coach.name,
          serviceTitle: svc.title,
          reason: "no booking options configured",
        });
      } else if (
        svc.options.some(
          (opt) =>
            typeof opt.priceCents !== "number" ||
            !Number.isFinite(opt.priceCents) ||
            opt.priceCents < 0
        )
      ) {
        pricingIssues.push({
          coachName: coach.name,
          serviceTitle: svc.title,
          reason: "invalid negative or non-numeric priceCents",
        });
      }
    }
  }

  // 5. External URL liveness check (capped at MAX_URLS_TO_CHECK unique URLs)
  const seenUrls = new Set<string>();
  const urlCandidates: { url: string; label: string }[] = [];
  for (const s of activePublicSources) {
    if (s.sourceUrl && /^https?:\/\//i.test(s.sourceUrl) && !seenUrls.has(s.sourceUrl)) {
      seenUrls.add(s.sourceUrl);
      urlCandidates.push({ url: s.sourceUrl, label: s.gymName });
    }
  }
  for (const l of publishedListings) {
    if (
      urlCandidates.length >= MAX_URLS_TO_CHECK
    ) {
      break;
    }
    if (
      l.externalUrl &&
      /^https?:\/\//i.test(l.externalUrl) &&
      !seenUrls.has(l.externalUrl)
    ) {
      seenUrls.add(l.externalUrl);
      urlCandidates.push({ url: l.externalUrl, label: `${l.gymName} — ${l.title}` });
    }
  }

  const { broken: brokenLinks, botBlocked: botBlockedLinks } =
    await checkUrlsConcurrently(urlCandidates.slice(0, MAX_URLS_TO_CHECK));

  const totalIssues =
    duplicateAddresses.length +
    messyGymNames.length +
    staleListings.length +
    pricingIssues.length +
    brokenLinks.length;

  let emailSent = false;
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if ((totalIssues > 0 || forceEmail) && !dryRun && resendKey) {
    const fromAddress =
      process.env.RESEND_FROM_EMAIL || "CheerSphere <bookings@cheersphere.net>";
    const subject =
      totalIssues === 0
        ? "CheerSphere Weekly Health Check: All Clear"
        : `CheerSphere Weekly Health Check: ${totalIssues} issue${
            totalIssues === 1 ? "" : "s"
          } need attention`;
    const html = renderAlertHtml({
      checkedAt,
      totalIssues,
      duplicateAddresses,
      messyGymNames,
      staleListings,
      pricingIssues,
      brokenLinks,
      botBlockedLinks,
    });
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [...OWNER_ADMIN_EMAILS],
        subject,
        html,
      }),
    });
    emailSent = res.ok;
  }

  return {
    ok: true,
    checkedAt,
    dryRun,
    totalIssues,
    summary: {
      activePublicSources: activePublicSources.length,
      publishedListings: publishedListings.length,
      urlsChecked: Math.min(urlCandidates.length, MAX_URLS_TO_CHECK),
      duplicateAddresses: duplicateAddresses.length,
      messyGymNames: messyGymNames.length,
      staleListings: staleListings.length,
      pricingIssues: pricingIssues.length,
      brokenLinks: brokenLinks.length,
      botBlockedWarnings: botBlockedLinks.length,
    },
    issues: {
      duplicateAddresses,
      messyGymNames,
      staleListings,
      pricingIssues,
      brokenLinks,
    },
    warnings: {
      botBlockedLinks,
    },
    emailSent,
  };
}

export async function GET(request: NextRequest) {
  const authorized = await authorizeCron(request);
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const dryRun = searchParams.get("dryRun") === "1";
  const forceEmail = searchParams.get("forceEmail") === "1";
  const result = await runSiteHealth(dryRun, forceEmail);
  return NextResponse.json(result);
}

export async function POST(request: NextRequest) {
  const authorized = await authorizeCron(request);
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const dryRun = searchParams.get("dryRun") === "1";
  const forceEmail = searchParams.get("forceEmail") === "1";
  const result = await runSiteHealth(dryRun, forceEmail);
  return NextResponse.json(result);
}
