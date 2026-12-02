import Link from "next/link";
import { GymsDirectory } from "@/components/GymsDirectory";

export const metadata = {
  title: "Cheer Gyms & Floor Space Rentals | CheerSphere",
  description:
    "Explore cheer gyms, browse coaches and auto-synced portals, or rent spring floor space.",
};

export default function GymsPage() {
  return (
    <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
            Gyms &amp; Floor Rentals
          </p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-slate-900 mt-1">
            Training Facilities &amp; Space Rentals
          </h1>
          <p className="text-slate-600 mt-2">
            Find cheer gyms near you, browse coaches and auto-synced classes, or
            rent spring floor space for teams and clinics.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <Link
            href="/browse?type=Gym%20Rental"
            className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm"
          >
            Browse Floor Rentals
          </Link>
          <Link
            href="/account?role=gym"
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold"
          >
            List Your Gym Space
          </Link>
        </div>
      </div>

      <GymsDirectory />
    </div>
  );
}
