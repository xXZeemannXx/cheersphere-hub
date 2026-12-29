import Link from "next/link";
import { GymsDirectory } from "@/components/GymsDirectory";
import { queryGymsPage } from "@/lib/catalogQuery";
import {
  dbListAllServices,
  dbListCoaches,
  dbListLocations,
  toPublicCoach,
} from "@/lib/supabaseDb";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Cheer Gyms & Floor Space Rentals | CheerSphere",
  description:
    "Explore cheer gyms, browse coaches and auto-synced portals, or rent spring floor space.",
  alternates: { canonical: "/gyms" },
  openGraph: {
    title: "Cheer Gyms & Floor Space Rentals | CheerSphere",
    description:
      "Explore cheer gyms, browse coaches and auto-synced portals, or rent spring floor space.",
    url: "https://www.cheersphere.net/gyms",
    type: "website",
  },
};

export default async function GymsPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    q?: string;
    state?: string;
    page?: string;
  }>;
}) {
  const sp = await searchParams;
  const tab = sp.tab === "clinics" ? "clinics" : "gyms";
  const q = sp.q || "";
  const state = sp.state || "";
  const page = Math.max(1, Number(sp.page) || 1);

  const [initialPageData, rawCoaches, liveServices, liveLocations] =
    await Promise.all([
      queryGymsPage({
        tab,
        q,
        state,
        page,
        pageSize: 24,
      }),
      dbListCoaches(),
      dbListAllServices(),
      dbListLocations(),
    ]);
  const publicCoaches = rawCoaches.map(toPublicCoach);

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10 py-5 sm:py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-5 sm:mb-8">
        <div className="max-w-2xl">
          <p className="hidden sm:block text-xs font-bold uppercase tracking-wider text-brand-600">
            Gyms &amp; Floor Rentals
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-4xl text-slate-900 sm:mt-1">
            Gyms &amp; Space Rentals
          </h1>
          <p className="hidden sm:block text-slate-600 mt-1.5 text-sm">
            Find cheer gyms near you, browse coaches and auto-synced classes, or
            rent spring floor space for teams and clinics.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
          <Link
            href="/browse?type=Gym%20Rental"
            className="text-center px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-semibold shadow-sm whitespace-nowrap"
          >
            Browse Rentals
          </Link>
          <Link
            href="/account?role=gym"
            className="text-center px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold whitespace-nowrap"
          >
            List Your Gym
          </Link>
        </div>
      </div>

      <GymsDirectory
        initialPageData={initialPageData}
        initialTab={tab}
        initialQuery={q}
        initialState={state}
        initialCoaches={publicCoaches}
        initialServices={liveServices}
        initialLocations={liveLocations}
      />
    </div>
  );
}
