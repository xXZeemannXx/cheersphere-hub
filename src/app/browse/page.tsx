import { Suspense } from "react";
import { BrowseCatalog } from "@/components/BrowseCatalog";
import {
  dbListAllServices,
  dbListCoaches,
  dbListGymSources,
  dbListImportedListings,
} from "@/lib/supabaseDb";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Explore Cheer Lessons, Classes & Gyms | CheerSphere",
  description:
    "Filter private coed stunting, tumbling, flyer flexibility, and conditioning lessons by coach or gym.",
};

export default async function BrowsePage() {
  const [rawCoaches, services, sources, listings] = await Promise.all([
    dbListCoaches(),
    dbListAllServices(),
    dbListGymSources(),
    dbListImportedListings(true),
  ]);

  // Strip private calendar URLs before passing to client component
  const coaches = rawCoaches.map(({ externalCalendarIcsUrl: _omit, ...c }) => {
    void _omit;
    return c;
  });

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
          Book participating CheerSphere coaches directly (pay at lesson), or
          jump straight to auto-synced classes, clinics, and floor rentals on
          Acuity &amp; iClassPro.
        </p>
      </div>

      <Suspense fallback={null}>
        <BrowseCatalog
          initialCoaches={coaches}
          initialServices={services}
          initialSources={sources}
          initialListings={listings}
        />
      </Suspense>
    </div>
  );
}
