import { Suspense } from "react";
import { notFound } from "next/navigation";
import {
  dbGetPopUpEvent,
  dbListCoaches,
  getServicesForCoach,
} from "@/lib/supabaseDb";
import { PopUpEventClient } from "@/components/PopUpEventClient";

export const dynamic = "force-dynamic";

export default async function PopUpEventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [event, allCoaches] = await Promise.all([
    dbGetPopUpEvent(slug),
    dbListCoaches(),
  ]);

  if (!event) notFound();

  const excludedSet = new Set(event.excludedCategories || []);

  const entries = event.coaches
    .filter((slot) => slot.active)
    .map((slot) => {
      const coach = allCoaches.find((c) => c.id === slot.coachId);
      if (!coach) return null;
      const allSvcs = getServicesForCoach(coach);
      const allowedByVenue =
        excludedSet.size > 0
          ? allSvcs.filter((s) => !excludedSet.has(s.category))
          : allSvcs;
      const services =
        slot.serviceIds && slot.serviceIds.length > 0
          ? allowedByVenue.filter((s) => slot.serviceIds!.includes(s.id))
          : allowedByVenue;
      return {
        coach,
        startTime: slot.startTime,
        endTime: slot.endTime,
        timeBlocks: slot.timeBlocks,
        dayWindows: slot.dayWindows,
        dayBlocks: slot.dayBlocks,
        services,
      };
    })
    .filter((e): e is NonNullable<typeof e> => Boolean(e));

  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto px-6 py-16 text-center text-sm text-slate-500">
          Loading pop-up clinic...
        </div>
      }
    >
      <PopUpEventClient event={event} entries={entries} />
    </Suspense>
  );
}
