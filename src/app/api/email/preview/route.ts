import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import { COACHES, LOCATIONS } from "@/lib/data";
import { Booking } from "@/lib/types";
import {
  renderBookingConfirmationEmail,
  renderCancellationCreditEmail,
  renderCoachBookingAlertEmail,
  renderLessonReminder24hEmail,
} from "@/lib/emailTemplates";

export const dynamic = "force-dynamic";

function buildSampleBooking(): Booking {
  const coach = COACHES[0];
  const loc = LOCATIONS[0];
  return {
    id: "bk_preview_sample",
    confirmationCode: "CS-8424",
    serviceId: "coed-stunting-zach",
    serviceTitle: "Coed Stunting",
    optionId: "zach-coed-60",
    durationMinutes: 60,
    priceCents: 13000,
    coachId: coach.id,
    coachName: coach.name,
    coachPaymentMethods: coach.paymentMethods,
    coachPaymentInstructions:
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

export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    const auth = await verifyRequestUser(request);
    if (!auth.ok || !auth.isAdmin) {
      return NextResponse.json(
        { error: "Admin authorization required for email previews in production." },
        { status: 403 }
      );
    }
  }

  const coach = COACHES[0];
  const loc = LOCATIONS[0];
  const sample = buildSampleBooking();
  const template = new URL(request.url).searchParams.get("template");

  const confirmation = renderBookingConfirmationEmail(sample, coach, loc);
  const coachAlert = renderCoachBookingAlertEmail(sample, coach);
  const cancellation = renderCancellationCreditEmail(sample, coach, {
    creditAmountCents: sample.priceCents,
  });
  const reminder = renderLessonReminder24hEmail(sample, coach, loc);

  if (template === "confirmation") {
    return new NextResponse(confirmation.html, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
  if (template === "coach_alert") {
    return new NextResponse(coachAlert.html, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
  if (template === "cancellation") {
    return new NextResponse(cancellation.html, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
  if (template === "reminder") {
    return new NextResponse(reminder.html, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  const modeBadge = process.env.RESEND_API_KEY?.trim()
    ? "RESEND_API_KEY detected (live mode)"
    : "Preview fallback mode (RESEND_API_KEY not set)";

  const indexHtml = `<!DOCTYPE html>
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
    <p style="margin:0;font-size:13px;color:#475569;">${modeBadge} · From: <code>bookings@cheersphere.net</code> · Reply-To: coach notification email</p>
  </div>
  <div class="grid">
    <div class="card"><h2>1. Booking Confirmation (Parent)</h2><p>Subject: ${confirmation.subject}</p><iframe src="/api/email/preview?template=confirmation"></iframe></div>
    <div class="card"><h2>2. Coach Booking Alert (Coach)</h2><p>Subject: ${coachAlert.subject}</p><iframe src="/api/email/preview?template=coach_alert"></iframe></div>
    <div class="card"><h2>3. Cancellation &amp; Credit Issued</h2><p>Subject: ${cancellation.parentSubject}</p><iframe src="/api/email/preview?template=cancellation"></iframe></div>
    <div class="card"><h2>4. 24-Hour Lesson Reminder</h2><p>Subject: ${reminder.subject}</p><iframe src="/api/email/preview?template=reminder"></iframe></div>
  </div>
</body>
</html>`;

  return new NextResponse(indexHtml, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
