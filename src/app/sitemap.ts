import type { MetadataRoute } from "next";
import { dbListCoaches } from "@/lib/supabaseDb";
import { COACHES } from "@/lib/data";

const BASE_URL = "https://www.cheersphere.net";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let coaches = COACHES;
  try {
    const live = await dbListCoaches();
    if (live.length > 0) coaches = live;
  } catch {
    // fallback to static coach list
  }

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}/`, changeFrequency: "daily", priority: 1.0 },
    { url: `${BASE_URL}/browse`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/coaches`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/gyms`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/book`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE_URL}/bookings`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${BASE_URL}/terms`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${BASE_URL}/privacy`, changeFrequency: "monthly", priority: 0.3 },
    {
      url: `${BASE_URL}/cancellation-policy`,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];

  const coachRoutes: MetadataRoute.Sitemap = coaches.map((coach) => ({
    url: `${BASE_URL}/coaches/${encodeURIComponent(coach.slug)}`,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...staticRoutes, ...coachRoutes];
}
