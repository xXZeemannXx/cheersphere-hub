import { Booking, Coach } from "./types";
import { formatPrice } from "./data";
import { formatTime12h } from "./availability";

/**
 * Sends booking confirmation email to the Parent/Athlete (with Coach's payment details)
 * and a new booking alert email to the Coach (including any repeat unpaid-flag warning).
 *
 * Uses Resend automatically when RESEND_API_KEY is configured; otherwise returns
 * a structured preview so the flow can be tested without live email credentials.
 */
export async function sendBookingEmails(
  booking: Booking,
  coach: Coach
): Promise<{
  parentSubject: string;
  coachSubject: string;
  deliveredVia: "resend_live" | "preview_mode";
}> {
  const timeRange = `${formatTime12h(booking.startTime)}–${formatTime12h(
    booking.endTime
  )} ET`;
  const price = formatPrice(booking.priceCents);
  const paymentLine =
    booking.coachPaymentInstructions ||
    coach.paymentInstructions ||
    booking.coachPaymentMethods.join(" · ");

  const parentSubject = `CheerSphere Confirmed: ${booking.serviceTitle} with ${coach.name} (${booking.date})`;
  const coachSubject = `${
    booking.priorUnpaidFlags && booking.priorUnpaidFlags > 0
      ? "⚠ [Unpaid Flag Reminder] "
      : ""
  }New Booking: ${booking.athleteName} · ${booking.serviceTitle} (${booking.date})`;

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey) {
    return {
      parentSubject,
      coachSubject,
      deliveredVia: "preview_mode",
    };
  }

  const fromAddress =
    process.env.RESEND_FROM_EMAIL || "CheerSphere <bookings@cheersphere.net>";

  const parentHtml = `
    <div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;">
      <h2 style="color:#1d4ed8;">Your CheerSphere Reservation is Confirmed!</h2>
      <p>Confirmation Code: <strong>${booking.confirmationCode}</strong></p>
      <p><strong>Lesson:</strong> ${booking.serviceTitle} (${booking.durationMinutes} min) with ${coach.name}</p>
      <p><strong>When:</strong> ${booking.date} · ${timeRange}</p>
      <p><strong>Where:</strong> ${booking.locationName} (${booking.locationAddress})</p>
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0;" />
      <p><strong>How to Pay Your Coach (${price} due directly):</strong><br/>${paymentLine}</p>
      <p style="font-size:12px;color:#64748b;">Cancellation Policy: ${coach.cancellationPolicy}</p>
    </div>
  `;

  const coachHtml = `
    <div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;">
      <h2 style="color:#1d4ed8;">New Private Lesson Booking</h2>
      ${
        booking.priorUnpaidFlags && booking.priorUnpaidFlags > 0
          ? `<div style="background:#fef3c7;border:1px solid #f59e0b;padding:12px;border-radius:8px;margin-bottom:14px;">
              <strong>Heads-up:</strong> This parent/athlete (${booking.contactEmail}) has <strong>${booking.priorUnpaidFlags}</strong> previous unpaid/no-show flag(s) on file.
            </div>`
          : ""
      }
      <p><strong>Athlete:</strong> ${booking.athleteName} (Age ${booking.athleteAge} · ${booking.athleteLevel})</p>
      <p><strong>Parent / Contact:</strong> ${booking.parentName || "Athlete"} · ${booking.contactEmail} · ${booking.contactPhone}</p>
      <p><strong>Session:</strong> ${booking.serviceTitle} (${booking.durationMinutes} min · ${price})</p>
      <p><strong>When:</strong> ${booking.date} · ${timeRange}</p>
      <p><strong>Gym:</strong> ${booking.locationName}</p>
      ${booking.notes ? `<p><strong>Goal Notes:</strong> ${booking.notes}</p>` : ""}
    </div>
  `;

  try {
    const [parentRes, coachRes] = await Promise.all([
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [booking.contactEmail],
          subject: parentSubject,
          html: parentHtml,
        }),
      }),
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [coach.email],
          subject: coachSubject,
          html: coachHtml,
        }),
      }),
    ]);

    if (!parentRes.ok || !coachRes.ok) {
      console.error("Resend rejected email:", {
        parentStatus: parentRes.status,
        coachStatus: coachRes.status,
      });
      return {
        parentSubject,
        coachSubject,
        deliveredVia: "preview_mode",
      };
    }

    return {
      parentSubject,
      coachSubject,
      deliveredVia: "resend_live",
    };
  } catch (err) {
    console.error("Resend email delivery failed:", err);
    return {
      parentSubject,
      coachSubject,
      deliveredVia: "preview_mode",
    };
  }
}
