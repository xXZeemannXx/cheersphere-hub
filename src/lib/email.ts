import { Booking, Coach } from "./types";
import { formatPrice } from "./data";
import { formatTime12h } from "./availability";
import { DEFAULT_NOTIFICATION_SETTINGS, isProCoach } from "./coachTier";

/**
 * Sends booking confirmation email to the Parent/Athlete (with Coach's payment details)
 * and a new booking alert email to the Coach (including any repeat unpaid-flag warning).
 *
 * Enforces Pro tier gating on the server: Free coaches do not trigger automated Resend emails.
 */
export async function sendBookingEmails(
  booking: Booking,
  coach: Coach
): Promise<{
  parentSubject: string;
  coachSubject: string;
  deliveredVia: "resend_live" | "preview_mode" | "pro_required";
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

  if (!isProCoach(coach)) {
    return {
      parentSubject,
      coachSubject,
      deliveredVia: "pro_required",
    };
  }

  const prefs = {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...(coach.notificationSettings || {}),
  };

  if (!prefs.bookingConfirmation && !prefs.coachAlert) {
    return {
      parentSubject,
      coachSubject,
      deliveredVia: "preview_mode",
    };
  }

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
  const replyToAddress = coach.replyToEmail?.trim() || coach.email;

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
    const requests: Promise<Response>[] = [];
    if (prefs.bookingConfirmation) {
      requests.push(
        fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromAddress,
            to: [booking.contactEmail],
            reply_to: replyToAddress,
            subject: parentSubject,
            html: parentHtml,
          }),
        })
      );
    }
    if (prefs.coachAlert) {
      requests.push(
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
        })
      );
    }

    const responses = await Promise.all(requests);
    if (responses.some((r) => !r.ok)) {
      console.error("Resend rejected booking email:", responses.map((r) => r.status));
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

/**
 * Sends a booking cancellation email to parent & coach when the coach has Pro
 * and cancellation alerts enabled.
 */
export async function sendCancellationEmail(
  booking: Booking,
  coach: Coach
): Promise<{ deliveredVia: "resend_live" | "preview_mode" | "pro_required" }> {
  if (!isProCoach(coach)) {
    return { deliveredVia: "pro_required" };
  }
  const prefs = {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...(coach.notificationSettings || {}),
  };
  if (!prefs.cancellation) {
    return { deliveredVia: "preview_mode" };
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey) {
    return { deliveredVia: "preview_mode" };
  }

  const fromAddress =
    process.env.RESEND_FROM_EMAIL || "CheerSphere <bookings@cheersphere.net>";
  const replyToAddress = coach.replyToEmail?.trim() || coach.email;
  const timeRange = `${formatTime12h(booking.startTime)}–${formatTime12h(
    booking.endTime
  )} ET`;
  const subject = `CheerSphere Cancelled: ${booking.serviceTitle} (${booking.date})`;
  const html = `
    <div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;">
      <h2 style="color:#b91c1c;">Reservation Cancelled</h2>
      <p>Confirmation Code: <strong>${booking.confirmationCode}</strong></p>
      <p><strong>Lesson:</strong> ${booking.serviceTitle} with ${coach.name}</p>
      <p><strong>Athlete:</strong> ${booking.athleteName}</p>
      <p><strong>Original Time:</strong> ${booking.date} · ${timeRange}</p>
      <p><strong>Location:</strong> ${booking.locationName}</p>
      <p style="font-size:12px;color:#64748b;">Reply to this email if you'd like to book another slot.</p>
    </div>
  `;

  try {
    const [pRes, cRes] = await Promise.all([
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [booking.contactEmail],
          reply_to: replyToAddress,
          subject,
          html,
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
          subject: `[Cancelled] ${booking.athleteName} · ${booking.date}`,
          html,
        }),
      }),
    ]);

    if (!pRes.ok || !cRes.ok) {
      console.error("Resend rejected cancellation email:", {
        parentStatus: pRes.status,
        coachStatus: cRes.status,
      });
      return { deliveredVia: "preview_mode" };
    }
    return { deliveredVia: "resend_live" };
  } catch (err) {
    console.error("Resend cancellation email failed:", err);
    return { deliveredVia: "preview_mode" };
  }
}
