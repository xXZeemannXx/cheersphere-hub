import * as webpush from "web-push";
import { getSupabaseServerAdmin } from "./supabase";
import { Booking, Coach } from "./types";
import { formatTime12h } from "./availability";

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  renotify?: boolean;
  icon?: string;
  badge?: string;
}

interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

let vapidConfiguredFor: string | null = null;

export function getVapidPublicKey(): string {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || "";
}

export function isPushConfigured(): boolean {
  return Boolean(
    getVapidPublicKey() && process.env.VAPID_PRIVATE_KEY?.trim()
  );
}

function configureWebPush(): boolean {
  const publicKey = getVapidPublicKey();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
  if (!publicKey || !privateKey) return false;
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:cheerspheresupport@gmail.com";
  const cacheKey = `${subject}:${publicKey}:${privateKey.slice(0, 8)}`;
  if (vapidConfiguredFor !== cacheKey) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfiguredFor = cacheKey;
  }
  return true;
}

async function sendPushToSubscriptions(
  rows: PushSubscriptionRow[],
  payload: PushPayload
): Promise<{ sent: number; failed: number; removed: number }> {
  if (!rows.length || !configureWebPush()) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  const deduped = new Map<string, PushSubscriptionRow>();
  for (const row of rows) {
    if (row.endpoint && row.p256dh && row.auth && !deduped.has(row.endpoint)) {
      deduped.set(row.endpoint, row);
    }
  }

  const bodyJson = JSON.stringify({
    title: payload.title,
    body: payload.body,
    icon: payload.icon || "/images/cheersphere-logo.png",
    badge: payload.badge || "/images/cheersphere-logo.png",
    tag: payload.tag,
    renotify: Boolean(payload.renotify),
    data: { url: payload.url || "/" },
  });

  let sent = 0;
  let failed = 0;
  const expiredEndpoints: string[] = [];

  await Promise.all(
    Array.from(deduped.values()).map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          bodyJson
        );
        sent += 1;
      } catch (err) {
        const statusCode =
          err && typeof err === "object" && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.push(sub.endpoint);
        } else {
          failed += 1;
          console.error("Web push send warning:", statusCode || err);
        }
      }
    })
  );

  if (expiredEndpoints.length > 0) {
    try {
      const admin = getSupabaseServerAdmin();
      if (admin) {
        await admin
          .from("push_subscriptions")
          .delete()
          .in("endpoint", expiredEndpoints);
      }
    } catch (err) {
      console.error("Failed to prune expired push subscriptions:", err);
    }
  }

  return { sent, failed, removed: expiredEndpoints.length };
}

export async function sendPushToUserId(
  userId: string,
  payload: PushPayload
): Promise<{ sent: number; failed: number; removed: number }> {
  try {
    const admin = getSupabaseServerAdmin();
    if (!admin || !userId || !isPushConfigured()) {
      return { sent: 0, failed: 0, removed: 0 };
    }
    const { data, error } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", userId);
    if (error || !data) return { sent: 0, failed: 0, removed: 0 };
    return await sendPushToSubscriptions(data as PushSubscriptionRow[], payload);
  } catch (err) {
    console.error("sendPushToUserId error:", err);
    return { sent: 0, failed: 0, removed: 0 };
  }
}

export async function sendPushToEmail(
  email: string,
  payload: PushPayload
): Promise<{ sent: number; failed: number; removed: number }> {
  try {
    const admin = getSupabaseServerAdmin();
    const normalized = email?.trim().toLowerCase();
    if (!admin || !normalized || !isPushConfigured()) {
      return { sent: 0, failed: 0, removed: 0 };
    }
    const { data, error } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("email", normalized);
    if (error || !data) return { sent: 0, failed: 0, removed: 0 };
    return await sendPushToSubscriptions(data as PushSubscriptionRow[], payload);
  } catch (err) {
    console.error("sendPushToEmail error:", err);
    return { sent: 0, failed: 0, removed: 0 };
  }
}

export async function sendPushToCoach(
  coach: Pick<Coach, "id" | "email" | "ownerUserId">,
  payload: PushPayload
): Promise<{ sent: number; failed: number; removed: number }> {
  try {
    const admin = getSupabaseServerAdmin();
    if (!admin || !isPushConfigured()) {
      return { sent: 0, failed: 0, removed: 0 };
    }
    const normalizedEmail = (coach.email || "").trim().toLowerCase();
    const conditions = [`coach_id.eq.${coach.id}`];
    if (normalizedEmail) {
      conditions.push(`email.eq.${normalizedEmail}`);
    }
    if (coach.ownerUserId) {
      conditions.push(`user_id.eq.${coach.ownerUserId}`);
    }
    const { data, error } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .or(conditions.join(","));
    if (error || !data) return { sent: 0, failed: 0, removed: 0 };
    return await sendPushToSubscriptions(data as PushSubscriptionRow[], payload);
  } catch (err) {
    console.error("sendPushToCoach error:", err);
    return { sent: 0, failed: 0, removed: 0 };
  }
}

function bookingDetailUrl(booking: Booking): string {
  return `/booking/${encodeURIComponent(
    booking.id
  )}?code=${encodeURIComponent(
    booking.confirmationCode
  )}&email=${encodeURIComponent(booking.contactEmail)}`;
}

export async function sendBookingPushNotifications(
  booking: Booking,
  coach: Coach
): Promise<void> {
  if (!isPushConfigured()) return;
  try {
    const startLabel = formatTime12h(booking.startTime);
    await Promise.all([
      sendPushToEmail(booking.contactEmail, {
        title: "Lesson Confirmed",
        body: `${booking.serviceTitle} with ${coach.name} on ${booking.date} at ${startLabel} ET`,
        url: bookingDetailUrl(booking),
        tag: `booking-${booking.id}`,
      }),
      sendPushToCoach(coach, {
        title: "New Lesson Booked",
        body: `${booking.athleteName} · ${booking.serviceTitle} on ${booking.date} at ${startLabel} ET`,
        url: "/dashboard?view=coach",
        tag: `coach-booking-${booking.id}`,
      }),
    ]);
  } catch (err) {
    console.error("sendBookingPushNotifications warning:", err);
  }
}

export async function sendBookingUpdatedPushNotifications(
  booking: Booking,
  coach: Coach
): Promise<void> {
  if (!isPushConfigured()) return;
  try {
    const startLabel = formatTime12h(booking.startTime);
    await Promise.all([
      sendPushToEmail(booking.contactEmail, {
        title: "Lesson Updated",
        body: `${coach.name} updated your ${booking.serviceTitle} (${booking.durationMinutes}m) to ${booking.date} at ${startLabel} ET`,
        url: bookingDetailUrl(booking),
        tag: `booking-update-${booking.id}`,
        renotify: true,
      }),
      sendPushToCoach(coach, {
        title: "Lesson Updated",
        body: `${booking.athleteName} · ${booking.serviceTitle} (${booking.durationMinutes}m) on ${booking.date} at ${startLabel} ET`,
        url: "/dashboard?view=coach",
        tag: `coach-update-${booking.id}`,
        renotify: true,
      }),
    ]);
  } catch (err) {
    console.error("sendBookingUpdatedPushNotifications warning:", err);
  }
}

export async function sendBookingCancelledPushNotifications(
  booking: Booking,
  coach: Coach,
  opts?: { cancelledByCoach?: boolean }
): Promise<void> {
  if (!isPushConfigured()) return;
  try {
    const startLabel = formatTime12h(booking.startTime);
    const byCoach = Boolean(opts?.cancelledByCoach);
    await Promise.all([
      sendPushToEmail(booking.contactEmail, {
        title: byCoach ? "Lesson Cancelled by Coach" : "Lesson Cancelled",
        body: `${booking.serviceTitle} with ${coach.name} on ${booking.date} (${startLabel} ET)`,
        url: "/account",
        tag: `booking-cancel-${booking.id}`,
        renotify: true,
      }),
      sendPushToCoach(coach, {
        title: byCoach ? "Lesson Cancelled" : "Parent Cancelled Lesson",
        body: `${booking.athleteName} · ${booking.serviceTitle} on ${booking.date} (${startLabel} ET) — slot reopened`,
        url: "/dashboard?view=coach",
        tag: `coach-cancel-${booking.id}`,
        renotify: true,
      }),
    ]);
  } catch (err) {
    console.error("sendBookingCancelledPushNotifications warning:", err);
  }
}

export async function sendLessonReminderPush(
  booking: Booking,
  coach: Coach,
  timing: "same_day_afternoon" | "night_before_morning"
): Promise<{ sent: number }> {
  if (!isPushConfigured()) return { sent: 0 };
  const startLabel = formatTime12h(booking.startTime);
  const res = await sendPushToEmail(booking.contactEmail, {
    title:
      timing === "night_before_morning"
        ? "Lesson Tomorrow Morning"
        : "Lesson Today",
    body: `${booking.athleteName} with ${coach.name} at ${startLabel} ET · ${booking.locationName}`,
    url: bookingDetailUrl(booking),
    tag: `reminder-${booking.id}`,
  });
  return { sent: res.sent };
}

export async function sendCoachDailyDigestPush(
  coach: Coach,
  date: string,
  bookings: Booking[]
): Promise<{ sent: number }> {
  if (!isPushConfigured() || bookings.length === 0) return { sent: 0 };
  const sorted = [...bookings].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  );
  const res = await sendPushToCoach(coach, {
    title: "Today's CheerSphere Schedule",
    body: `${sorted.length} lesson${sorted.length === 1 ? "" : "s"} today starting at ${formatTime12h(sorted[0].startTime)} ET`,
    url: "/dashboard?view=coach",
    tag: `digest-${coach.id}-${date}`,
  });
  return { sent: res.sent };
}
