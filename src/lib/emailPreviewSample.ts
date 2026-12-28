import { COACHES, LOCATIONS } from "./data";
import { Booking, Coach, GymLocation } from "./types";
import {
  renderBookingConfirmationEmail,
  renderBookingRescheduledEmail,
  renderCancellationCreditEmail,
  renderCoachBookingAlertEmail,
  renderCoachDailyScheduleEmail,
  renderLessonReminder24hEmail,
} from "./emailTemplates";

export type EmailTemplateKey =
  | "confirmation"
  | "coach_alert"
  | "cancellation"
  | "reminder"
  | "coach_daily_schedule"
  | "rescheduled";

export interface RenderedPreviewTemplate {
  key: EmailTemplateKey;
  label: string;
  shortLabel: string;
  subject: string;
  html: string;
}

export function getResendFromAddress(): string {
  return (
    process.env.RESEND_FROM_EMAIL?.trim() ||
    "CheerSphere <bookings@cheersphere.net>"
  );
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function buildSampleBookingForCoach(
  coach?: Coach,
  location?: GymLocation
): Booking {
  const c = coach || COACHES[0];
  const loc = location || LOCATIONS[0];
  return {
    id: "bk_preview_sample",
    confirmationCode: "CS-8424",
    serviceId: "coed-stunting-sample",
    serviceTitle: "Coed Stunting",
    optionId: "sample-coed-60",
    durationMinutes: 60,
    priceCents: 13000,
    coachId: c.id,
    coachName: c.name,
    coachPaymentMethods: c.paymentMethods,
    coachPaymentInstructions:
      c.paymentInstructions ||
      "Venmo @ZachCheer · Zelle zachjlemunyon@gmail.com · Cash at lesson",
    locationId: loc.id,
    locationName: loc.name,
    locationAddress: loc.address,
    date: "2026-12-26",
    startTime: "14:00",
    endTime: "15:00",
    athleteName: "Maya Johnson",
    athleteAge: 14,
    athleteLevel: "Level 4",
    parentName: "Sarah Johnson",
    contactEmail: "sarah.example@gmail.com",
    contactPhone: "555-019-2834",
    notes: "Working on toss-to-hands and cupie stability.",
    guardianAttested: true,
    waiverAcknowledged: true,
    acceptedCancellationPolicyAt: new Date().toISOString(),
    creditAppliedCents: 0,
    priorUnpaidFlags: 1,
    status: "confirmed",
    paymentStatus: "pay_at_lesson",
    createdAt: new Date().toISOString(),
  };
}

export function renderAllPreviewTemplates(
  coach?: Coach,
  location?: GymLocation
): RenderedPreviewTemplate[] {
  const c = coach || COACHES[0];
  const loc = location || LOCATIONS[0];
  const sample = buildSampleBookingForCoach(c, loc);

  const confirmation = renderBookingConfirmationEmail(sample, c, loc);
  const coachAlert = renderCoachBookingAlertEmail(sample, c);
  const cancellation = renderCancellationCreditEmail(sample, c, {
    isCoachRefund: false,
  });
  const reminder = renderLessonReminder24hEmail(sample, c, loc, {
    timing: "same_day_afternoon",
  });
  const morningSample: Booking = {
    ...sample,
    id: "bk_preview_morning",
    confirmationCode: "CS-7102",
    athleteName: "Jordan Lee",
    athleteAge: 12,
    athleteLevel: "Level 3",
    startTime: "09:30",
    endTime: "10:30",
    paymentStatus: "paid",
    paidDirectly: false,
    priorUnpaidFlags: 0,
    notes: "Back handspring series & jumps.",
  };
  const coachDigest = renderCoachDailyScheduleEmail(c, sample.date, [
    morningSample,
    sample,
  ]);
  const rescheduledSample: Booking = {
    ...sample,
    startTime: "16:00",
    endTime: "17:00",
    rescheduledFrom: {
      date: sample.date,
      startTime: "14:00",
      endTime: "15:00",
      updatedAt: new Date().toISOString(),
    },
  };
  const rescheduled = renderBookingRescheduledEmail(rescheduledSample, c, loc);

  return [
    {
      key: "confirmation",
      label: "1. Booking Confirmation (Parent)",
      shortLabel: "Confirmation",
      subject: confirmation.subject,
      html: confirmation.html,
    },
    {
      key: "coach_alert",
      label: "2. Coach Booking Alert (Coach)",
      shortLabel: "Coach Alert",
      subject: coachAlert.subject,
      html: coachAlert.html,
    },
    {
      key: "cancellation",
      label: "3. Cancellation Notice",
      shortLabel: "Cancellation",
      subject: cancellation.parentSubject,
      html: cancellation.html,
    },
    {
      key: "reminder",
      label: "4. Lesson Reminder (Smart Timing)",
      shortLabel: "Reminder",
      subject: reminder.subject,
      html: reminder.html,
    },
    {
      key: "coach_daily_schedule",
      label: "5. Coach Morning Schedule Digest",
      shortLabel: "Morning Schedule",
      subject: coachDigest.subject,
      html: coachDigest.html,
    },
    {
      key: "rescheduled",
      label: "6. Lesson Time Updated (Reschedule)",
      shortLabel: "Rescheduled",
      subject: rescheduled.subject,
      html: rescheduled.html,
    },
  ];
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Self-contained HTML preview page using iframe srcdoc so no nested auth sub-requests occur.
 */
export function buildStandalonePreviewHtml(
  templates: RenderedPreviewTemplate[],
  modeBadge: string,
  fromAddress: string
): string {
  const cards = templates
    .map(
      (tpl) => `
    <div class="card">
      <h2>${escapeHtml(tpl.label)}</h2>
      <p>Subject: ${escapeHtml(tpl.subject)}</p>
      <iframe sandbox="allow-same-origin" srcdoc="${escapeAttr(tpl.html)}"></iframe>
    </div>`
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>CheerSphere Email Template Previews</title>
  <style>
    body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:24px;}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:20px;max-width:1200px;margin:0 auto;}
    .card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.04);}
    .card h2{font-size:14px;margin:0;padding:12px 16px;border-bottom:1px solid #e2e8f0;background:#f1f5f9;}
    .card p{font-size:12px;margin:0;padding:8px 16px;color:#475569;border-bottom:1px solid #e2e8f0;}
    iframe{width:100%;height:540px;border:0;display:block;background:#f1f5f9;}
  </style>
</head>
<body>
  <div style="max-width:1200px;margin:0 auto 20px;">
    <h1 style="margin:0 0 6px;font-size:22px;">CheerSphere Transactional Email Previews</h1>
    <p style="margin:0;font-size:13px;color:#475569;">${escapeHtml(modeBadge)} &middot; From: <code>${escapeHtml(fromAddress)}</code> &middot; Reply-To: coach notification email</p>
  </div>
  <div class="grid">
    ${cards}
  </div>
</body>
</html>`;
}
