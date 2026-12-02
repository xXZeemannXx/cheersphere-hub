import { Suspense } from "react";
import { BookingWizard } from "@/components/BookingWizard";

export const metadata = {
  title: "Reserve a Private Cheer Lesson | CheerSphere",
  description:
    "Select your lesson, NJ gym location, and open time slot — free to reserve, pay your coach directly.",
};

export default function BookPage() {
  return (
    <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-10">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
          Direct Coach Scheduling · $0 Due Online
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
        <BookingWizard />
      </Suspense>
    </div>
  );
}
