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
      const customClinicServices = (slot.customOffers || []).map((offer) => ({
        id: offer.id,
        slug: offer.id,
        coachId: coach.id,
        title: offer.title,
        category: "Flyer Training" as const,
        shortDescription: `${offer.title} at ${event.title}`,
        description: `${offer.title} at ${event.title}`,
        highlights: ["Clinic Special Offer", "Pay Coach Directly"],
        level: "All Levels" as const,
        ageRange: "All Ages",
        locationIds: [event.locationId],
        options: [
          {
            id: `${offer.id}_opt`,
            label: `${offer.durationMinutes} min`,
            durationMinutes: offer.durationMinutes,
            priceCents: offer.priceCents,
          },
        ],
      }));
      return {
        coach,
        startTime: slot.startTime,
        endTime: slot.endTime,
        timeBlocks: slot.timeBlocks,
        dayWindows: slot.dayWindows,
        dayBlocks: slot.dayBlocks,
        services: [...customClinicServices, ...services],
      };
    })
    .filter((e): e is NonNullable<typeof e> => Boolean(e));

  const publicEvent = { ...event, inviteCode: "" };

  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto px-6 py-16 text-center text-sm text-slate-500">
          Loading pop-up clinic...
        </div>
      }
    >
      <PopUpEventClient event={publicEvent} entries={entries} />
    </Suspense>
  );
}
