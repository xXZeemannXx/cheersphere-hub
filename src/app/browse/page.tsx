import { Suspense } from "react";
import { headers } from "next/headers";
import { BrowseCatalog } from "@/components/BrowseCatalog";
import { dbListAllServices, dbListCoaches } from "@/lib/supabaseDb";
import { queryBrowsePage } from "@/lib/catalogQuery";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Explore Cheer Lessons, Classes & Gyms | CheerSphere",
  description:
    "Filter private coed stunting, tumbling, flyer flexibility, and conditioning lessons by coach or gym.",
  alternates: { canonical: "/browse" },
  openGraph: {
    title: "Explore Cheer Lessons, Classes & Gyms | CheerSphere",
    description:
      "Filter private coed stunting, tumbling, flyer flexibility, and conditioning lessons by coach or gym.",
    url: "https://www.cheersphere.net/browse",
    type: "website",
  },
};

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    type?: string;
    location?: string;
    state?: string;
    page?: string;
  }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const reqHeaders = await headers();
  const rawLat = Number(reqHeaders.get("x-vercel-ip-latitude"));
  const rawLng = Number(reqHeaders.get("x-vercel-ip-longitude"));
  const initialApproxCoords =
    Number.isFinite(rawLat) &&
    Number.isFinite(rawLng) &&
    rawLat >= 18 &&
    rawLat <= 72 &&
    rawLng >= -170 &&
    rawLng <= -50
      ? { lat: rawLat, lng: rawLng }
      : null;

  const [rawCoaches, services, initialBrowsePage] = await Promise.all([
    dbListCoaches(),
    dbListAllServices(),
    queryBrowsePage({
      q: sp.q || undefined,
      category: sp.category || undefined,
      type: sp.type || undefined,
      locationId: sp.location || undefined,
      state: sp.state || undefined,
      page,
      pageSize: 20,
      includeMapPins: true,
    }),
  ]);

  // Strip private secrets & billing fields before passing to client component
  const coaches = rawCoaches.map(
    ({
      externalCalendarIcsUrl: _omitIcs,
      stripe_customer_id: _omitCust,
      stripe_account_id: _omitAcct,
      stripe_charges_enabled: _omitCharges,
      stripe_payouts_enabled: _omitPayouts,
      replyToEmail: _omitReply,
      notificationSettings: _omitNotif,
      plan_tier: _omitTier,
      pro_override: _omitOverride,
      ...c
    }) => {
      void _omitIcs;
      void _omitCust;
      void _omitAcct;
      void _omitCharges;
      void _omitPayouts;
      void _omitReply;
      void _omitNotif;
      void _omitTier;
      void _omitOverride;
      return c;
    }
  );

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10 py-4 sm:py-10">
      <div className="mb-3 sm:mb-6">
        <p className="hidden sm:block text-xs font-bold uppercase tracking-wider text-brand-600">
          All Cheer · One Search
        </p>
        <h1 className="font-display font-extrabold text-xl sm:text-4xl text-slate-900 sm:mt-1">
          Explore Cheer Lessons, Classes &amp; Gyms
        </h1>
        <p className="hidden sm:block text-slate-600 mt-2 max-w-2xl">
          Book participating CheerSphere coaches with no booking fees for
          parents (pay online where available or directly to your coach), or
          jump straight to auto-synced classes, clinics, and floor rentals on
          Acuity &amp; iClassPro.
        </p>
      </div>

      <Suspense fallback={null}>
        <BrowseCatalog
          initialCoaches={coaches}
          initialServices={services}
          initialBrowsePage={initialBrowsePage}
          initialApproxCoords={initialApproxCoords}
        />
      </Suspense>
    </div>
  );
}
