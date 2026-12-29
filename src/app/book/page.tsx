import { Suspense } from "react";
import { BookingWizard } from "@/components/BookingWizard";
import { PAYMENT_POLICY } from "@/lib/policies";
import {
  dbListAllServices,
  dbListCoaches,
  dbListLocations,
  toPublicCoach,
} from "@/lib/supabaseDb";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Reserve a Private Cheer Lesson | CheerSphere",
  description: PAYMENT_POLICY.bookPageDescription,
  alternates: { canonical: "/book" },
  openGraph: {
    title: "Reserve a Private Cheer Lesson | CheerSphere",
    description: PAYMENT_POLICY.bookPageDescription,
    url: "https://www.cheersphere.net/book",
    type: "website",
  },
};

export default async function BookPage() {
  const [rawCoaches, liveLocations, liveServices] = await Promise.all([
    dbListCoaches(),
    dbListLocations(),
    dbListAllServices(),
  ]);
  const publicCoaches = rawCoaches.map(toPublicCoach);

  return (
    <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-10">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
          {PAYMENT_POLICY.bookPageEyebrow}
        </p>
        <h1 className="font-display font-extrabold text-3xl text-slate-900 mt-1">
          Reserve Your Private Session
        </h1>
      </div>

      <Suspense
        fallback={
          <div className="py-12 text-center text-sm text-slate-500">
            Loading booking calendar...
          </div>
        }
      >
        <BookingWizard
          initialCoaches={publicCoaches}
          initialLocations={liveLocations}
          initialServices={liveServices}
        />
      </Suspense>
    </div>
  );
}
