import { Suspense } from "react";
import { BrowseCatalog } from "@/components/BrowseCatalog";

export const metadata = {
  title: "Browse Private Cheer Lessons | CheerSphere",
  description:
    "Filter private coed stunting, tumbling, flyer flexibility, and conditioning lessons by coach or New Jersey gym.",
};

export default function BrowsePage() {
  return (
    <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-12">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
          All Cheer · One Search
        </p>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-slate-900 mt-1">
          Explore Cheer Lessons, Classes &amp; Gyms
        </h1>
        <p className="text-slate-600 mt-2 max-w-2xl">
          Book participating CheerSphere coaches directly (pay at lesson), or
          jump straight to auto-synced classes, clinics, and floor rentals on
          Acuity &amp; iClassPro.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="py-12 text-center text-sm text-slate-500">
            Loading private lessons...
          </div>
        }
      >
        <BrowseCatalog />
      </Suspense>
    </div>
  );
}
