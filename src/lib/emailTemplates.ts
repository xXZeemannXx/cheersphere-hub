import { Booking, Coach, GymLocation } from "./types";
import { formatPrice } from "./data";
import { formatTime12h } from "./availability";

const BASE_SITE_URL = "https://www.cheersphere.net";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wrapEmailShell(title: string, subtitle: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:#1d4ed8;padding:20px 24px;">
              <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#bfdbfe;">CheerSphere</p>
              <h1 style="margin:4px 0 0;font-size:20px;line-height:1.3;font-weight:800;color:#ffffff;">${escapeHtml(title)}</h1>
              <p style="margin:4px 0 0;font-size:13px;color:#dbeafe;">${escapeHtml(subtitle)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;font-size:14px;line-height:1.55;color:#334155;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;line-height:1.5;">
              <p style="margin:0;">Questions? Reply directly to this email or contact <a href="mailto:support@cheersphere.net" style="color:#1d4ed8;text-decoration:none;font-weight:600;">support@cheersphere.net</a>.</p>
              <p style="margin:6px 0 0;">
                <a href="${BASE_SITE_URL}/cancellation-policy" style="color:#475569;text-decoration:underline;">Cancellation &amp; Credit Policy</a>
                &nbsp;·&nbsp;
                <a href="${BASE_SITE_URL}/terms" style="color:#475569;text-decoration:underline;">Terms</a>
                &nbsp;·&nbsp;
                <a href="${BASE_SITE_URL}/privacy" style="color:#475569;text-decoration:underline;">Privacy</a>
              </p>
              <p style="margin:6px 0 0;color:#94a3b8;">CheerSphere LLC · [CheerSphere Business Address]</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function detailRow(label: string, value: string): string {
  return `
    <tr>
      <td style="padding:6px 0;font-size:12px;font-weight:700;color:#64748b;width:128px;vertical-align:top;">${escapeHtml(label)}</td>
      <td style="padding:6px 0;font-size:13px;font-weight:600;color:#0f172a;vertical-align:top;">${value}</td>
    </tr>`;
}

/**
 * 1. Booking Confirmation (to Parent)
 */
export function renderBookingConfirmationEmail(
  booking: Booking,
  coach: Coach,
  location?: GymLocation
): { subject: string; html: string } {
  const timeRange = `${formatTime12h(booking.startTime)}–${formatTime12h(
    booking.endTime
  )} ET`;
  const price = formatPrice(booking.priceCents);
  const creditApplied = booking.creditAppliedCents || 0;
  const remainingDue = Math.max(0, booking.priceCents - creditApplied);
  const paymentLine =
    booking.coachPaymentInstructions ||
    coach.paymentInstructions ||
    booking.coachPaymentMethods.join(" · ");
  const checkInNote =
    location?.waiverNote ||
    "Please arrive 10 minutes early. First-time visitors may need to complete the gym facility waiver at check-in.";

  const subject = `CheerSphere Confirmed: ${booking.serviceTitle} with ${coach.name} (${booking.date})`;

  const paymentSummaryHtml =
    creditApplied > 0
      ? `<div style="background:#eef2ff;border:1px solid #c7d2fe;border-radius:12px;padding:14px;margin:16px 0;">
          <p style="margin:0 0 4px;font-size:12px;font-weight:700;color:#3730a3;text-transform:uppercase;letter-spacing:0.04em;">Payment &amp; Lesson Credit Summary</p>
          <p style="margin:0;font-size:13px;color:#1e293b;">Lesson rate: <strong>${price}</strong> · Credit applied: <strong>−${formatPrice(creditApplied)}</strong> · Remaining due: <strong>${formatPrice(remainingDue)}</strong></p>
          ${remainingDue > 0 ? `<p style="margin:8px 0 0;font-size:12px;color:#475569;">Pay remaining balance directly to ${escapeHtml(coach.name)}: ${escapeHtml(paymentLine)}</p>` : `<p style="margin:8px 0 0;font-size:12px;color:#047857;font-weight:600;">Covered in full by your lesson credit — nothing due at check-in!</p>`}
        </div>`
      : `<div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;padding:14px;margin:16px 0;">
          <p style="margin:0 0 4px;font-size:12px;font-weight:700;color:#0369a1;text-transform:uppercase;letter-spacing:0.04em;">Payment Summary</p>
          <p style="margin:0;font-size:13px;color:#0f172a;"><strong>${price}</strong> due directly to ${escapeHtml(coach.name)}</p>
          <p style="margin:6px 0 0;font-size:12px;color:#475569;">${escapeHtml(paymentLine)}</p>
        </div>`;

  const html = wrapEmailShell(
    "Your Lesson is Confirmed!",
    `Confirmation Code: ${booking.confirmationCode}`,
    `
      <p style="margin:0 0 14px;">Hi ${escapeHtml(booking.parentName || booking.athleteName)}, your session with <strong>${escapeHtml(coach.name)}</strong> is all set.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;padding:8px 0;margin:0 0 14px;">
        ${detailRow("Athlete", `${escapeHtml(booking.athleteName)} (Age ${booking.athleteAge} · ${escapeHtml(booking.athleteLevel)})`)}
        ${detailRow("Lesson", `${escapeHtml(booking.serviceTitle)} (${booking.durationMinutes} min)`)}
        ${detailRow("Coach", escapeHtml(coach.name))}
        ${detailRow("Date & Time", `${escapeHtml(booking.date)} · ${escapeHtml(timeRange)}`)}
        ${detailRow("Gym", `${escapeHtml(booking.locationName)}<br/><span style="font-weight:400;color:#475569;">${escapeHtml(booking.locationAddress)}</span>`)}
      </table>
      ${paymentSummaryHtml}
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin:0 0 14px;">
        <p style="margin:0 0 3px;font-size:12px;font-weight:700;color:#0f172a;">Check-In &amp; Waiver Note</p>
        <p style="margin:0;font-size:12px;color:#475569;">${escapeHtml(checkInNote)}</p>
      </div>
      <p style="margin:0 0 16px;font-size:12px;color:#475569;background:#fefce8;border:1px solid #fde68a;border-radius:10px;padding:10px 12px;">
        <strong>Cancellation Policy:</strong> Parent-initiated cancellations are issued as a lesson credit with ${escapeHtml(coach.name)} (no cash refunds). Full refunds apply only if the coach cancels.
        <a href="${BASE_SITE_URL}/cancellation-policy" style="color:#1d4ed8;font-weight:600;">View policy</a>.
      </p>
      <a href="${BASE_SITE_URL}/booking/${encodeURIComponent(booking.id)}?code=${encodeURIComponent(booking.confirmationCode)}&email=${encodeURIComponent(booking.contactEmail)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:11px 18px;border-radius:10px;">
        View or Manage Booking
      </a>
    `
  );

  return { subject, html };
}

/**
 * 2. Coach Booking Alert (to Coach)
 */
export function renderCoachBookingAlertEmail(
  booking: Booking,
  coach: Coach
): { subject: string; html: string } {
  const timeRange = `${formatTime12h(booking.startTime)}–${formatTime12h(
    booking.endTime
  )} ET`;
  const price = formatPrice(booking.priceCents);
  const creditApplied = booking.creditAppliedCents || 0;
  const remainingDue = Math.max(0, booking.priceCents - creditApplied);

  const subject = `${
    booking.priorUnpaidFlags && booking.priorUnpaidFlags > 0
      ? "⚠ [Unpaid Flag Reminder] "
      : ""
  }New Booking: ${booking.athleteName} · ${booking.serviceTitle} (${booking.date})`;

  const flagBanner =
    booking.priorUnpaidFlags && booking.priorUnpaidFlags > 0
      ? `<div style="background:#fef3c7;border:1px solid #f59e0b;padding:12px 14px;border-radius:10px;margin-bottom:14px;font-size:13px;color:#78350f;">
          <strong>Heads-up:</strong> This family (${escapeHtml(booking.contactEmail)}) has <strong>${booking.priorUnpaidFlags}</strong> previous unpaid or no-show flag(s) on file.
        </div>`
      : "";

  const paymentStatusText =
    creditApplied > 0
      ? `Lesson Credit Applied (−${formatPrice(creditApplied)}) · Remaining due: ${formatPrice(remainingDue)}`
      : `Direct Pay (${price} due at lesson)`;

  const html = wrapEmailShell(
    "New Lesson Booking",
    `${booking.date} · ${timeRange}`,
    `
      ${flagBanner}
      <p style="margin:0 0 12px;">Hi ${escapeHtml(coach.name.split(" ")[0])}, a new athlete just reserved a spot on your schedule.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;padding:8px 0;margin:0 0 14px;">
        ${detailRow("Confirmation", escapeHtml(booking.confirmationCode))}
        ${detailRow("Athlete", `${escapeHtml(booking.athleteName)} (Age ${booking.athleteAge} · ${escapeHtml(booking.athleteLevel)})`)}
        ${detailRow("Parent / Contact", `${escapeHtml(booking.parentName || "Athlete")}<br/><span style="font-weight:400;color:#475569;">${escapeHtml(booking.contactEmail)} · ${escapeHtml(booking.contactPhone)}</span>`)}
        ${detailRow("Session", `${escapeHtml(booking.serviceTitle)} (${booking.durationMinutes} min)`)}
        ${detailRow("Date & Time", `${escapeHtml(booking.date)} · ${escapeHtml(timeRange)}`)}
        ${detailRow("Gym", escapeHtml(booking.locationName))}
        ${detailRow("Payment Status", escapeHtml(paymentStatusText))}
        ${booking.notes ? detailRow("Goal Notes", escapeHtml(booking.notes)) : ""}
      </table>
      <a href="${BASE_SITE_URL}/dashboard?view=coach" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:11px 18px;border-radius:10px;">
        Open Coach Hub
      </a>
    `
  );

  return { subject, html };
}

/**
 * 3. Cancellation & Credit Issued (to Parent & Coach)
 */
export function renderCancellationCreditEmail(
  booking: Booking,
  coach: Coach,
  opts?: { creditAmountCents?: number; isCoachRefund?: boolean }
): { parentSubject: string; coachSubject: string; html: string } {
  const timeRange = `${formatTime12h(booking.startTime)}–${formatTime12h(
    booking.endTime
  )} ET`;
  const isCoachRefund = Boolean(opts?.isCoachRefund);
  const creditCents = opts?.creditAmountCents ?? booking.priceCents;

  const parentSubject = isCoachRefund
    ? `Lesson Cancelled by Coach (Full Refund): ${booking.serviceTitle} (${booking.date})`
    : `Lesson Cancelled & ${formatPrice(creditCents)} Credit Issued: ${coach.name}`;

  const coachSubject = isCoachRefund
    ? `[Coach Cancelled] ${booking.athleteName} · ${booking.date} (Full Refund)`
    : `[Cancelled · Credit Issued] ${booking.athleteName} · ${booking.date}`;

  const outcomeBox = isCoachRefund
    ? `<div style="background:#f5f3ff;border:1px solid #c4b5fd;border-radius:12px;padding:14px;margin:16px 0;">
        <p style="margin:0 0 4px;font-size:12px;font-weight:700;color:#5b21b6;text-transform:uppercase;letter-spacing:0.04em;">Full Refund Guarantee</p>
        <p style="margin:0;font-size:14px;font-weight:700;color:#1e293b;">${formatPrice(booking.priceCents)} full refund applies</p>
        <p style="margin:6px 0 0;font-size:12px;color:#475569;">Because this session was cancelled by the coach, you are entitled to a full refund rather than a credit.</p>
      </div>`
    : `<div style="background:#ecfdf5;border:1px solid #6ee7b7;border-radius:12px;padding:14px;margin:16px 0;">
        <p style="margin:0 0 4px;font-size:12px;font-weight:700;color:#065f46;text-transform:uppercase;letter-spacing:0.04em;">Lesson Credit Issued</p>
        <p style="margin:0;font-size:18px;font-weight:800;color:#064e3b;">${formatPrice(creditCents)} available with ${escapeHtml(coach.name)}</p>
        <p style="margin:6px 0 0;font-size:12px;color:#047857;">Enter <strong>${escapeHtml(booking.contactEmail)}</strong> on your next booking with ${escapeHtml(coach.name)} and toggle &ldquo;Apply Lesson Credit&rdquo; before confirming.</p>
      </div>`;

  const html = wrapEmailShell(
    isCoachRefund ? "Lesson Cancelled — Full Refund" : "Lesson Cancelled & Credit Issued",
    `Confirmation Code: ${booking.confirmationCode}`,
    `
      <p style="margin:0 0 12px;">This reservation has been cancelled and the time slot has been reopened.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;padding:8px 0;margin:0 0 8px;">
        ${detailRow("Athlete", escapeHtml(booking.athleteName))}
        ${detailRow("Session", `${escapeHtml(booking.serviceTitle)} (${booking.durationMinutes} min)`)}
        ${detailRow("Coach", escapeHtml(coach.name))}
        ${detailRow("Original Slot", `${escapeHtml(booking.date)} · ${escapeHtml(timeRange)}`)}
        ${detailRow("Gym", escapeHtml(booking.locationName))}
      </table>
      ${outcomeBox}
      <a href="${BASE_SITE_URL}/book" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:11px 18px;border-radius:10px;">
        Book Another Lesson
      </a>
    `
  );

  return { parentSubject, coachSubject, html };
}

/**
 * 4. 24-Hour Lesson Reminder (to Parent)
 */
export function renderLessonReminder24hEmail(
  booking: Booking,
  coach: Coach,
  location?: GymLocation
): { subject: string; html: string } {
  const timeRange = `${formatTime12h(booking.startTime)}–${formatTime12h(
    booking.endTime
  )} ET`;
  const checkInNote =
    location?.waiverNote ||
    "Please arrive 10 minutes early and confirm any required gym waiver is signed before stepping on the floor.";

  const subject = `Reminder: ${booking.athleteName}'s lesson with ${coach.name} is tomorrow (${booking.date})`;

  const html = wrapEmailShell(
    "Lesson Reminder — See You Soon!",
    `${booking.date} · ${timeRange}`,
    `
      <p style="margin:0 0 12px;">Just a friendly reminder that <strong>${escapeHtml(booking.athleteName)}</strong> has a cheer lesson coming up with <strong>${escapeHtml(coach.name)}</strong>.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;padding:8px 0;margin:0 0 14px;">
        ${detailRow("Confirmation", escapeHtml(booking.confirmationCode))}
        ${detailRow("Lesson", `${escapeHtml(booking.serviceTitle)} (${booking.durationMinutes} min)`)}
        ${detailRow("Coach", escapeHtml(coach.name))}
        ${detailRow("Date & Time", `${escapeHtml(booking.date)} · ${escapeHtml(timeRange)}`)}
        ${detailRow("Gym Address", `${escapeHtml(booking.locationName)}<br/><span style="font-weight:400;color:#475569;">${escapeHtml(booking.locationAddress)}</span>`)}
      </table>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin:0 0 16px;">
        <p style="margin:0 0 3px;font-size:12px;font-weight:700;color:#0f172a;">Check-In Note</p>
        <p style="margin:0;font-size:12px;color:#475569;">${escapeHtml(checkInNote)}</p>
      </div>
      <a href="${BASE_SITE_URL}/booking/${encodeURIComponent(booking.id)}?code=${encodeURIComponent(booking.confirmationCode)}&email=${encodeURIComponent(booking.contactEmail)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;padding:11px 18px;border-radius:10px;">
        View Booking Details
      </a>
    `
  );

  return { subject, html };
}
