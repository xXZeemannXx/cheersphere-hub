import { Booking, Coach, GymLocation } from "./types";
import { DEFAULT_NOTIFICATION_SETTINGS, isProCoach } from "./coachTier";
import {
  renderBookingConfirmationEmail,
  renderCancellationCreditEmail,
  renderCoachBookingAlertEmail,
  renderLessonReminder24hEmail,
} from "./emailTemplates";

function getFromAddress(): string {
  return process.env.RESEND_FROM_EMAIL || "CheerSphere <bookings@cheersphere.net>";
}

function getCoachReplyTo(coach: Coach): string {
  return coach.replyToEmail?.trim() || coach.email;
}

/**
 * 1 & 2. Sends Booking Confirmation (to Parent) + Coach Booking Alert (to Coach).
 * Enforces isProCoach(coach) on the server.
 */
export async function sendBookingEmails(
  booking: Booking,
  coach: Coach,
  location?: GymLocation
): Promise<{
  parentSubject: string;
  coachSubject: string;
  deliveredVia: "resend_live" | "preview_mode" | "pro_required";
}> {
  const parentTpl = renderBookingConfirmationEmail(booking, coach, location);
  const coachTpl = renderCoachBookingAlertEmail(booking, coach);

  if (!isProCoach(coach)) {
    return {
      parentSubject: parentTpl.subject,
      coachSubject: coachTpl.subject,
      deliveredVia: "pro_required",
    };
  }

  const prefs = {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...(coach.notificationSettings || {}),
  };

  if (!prefs.bookingConfirmation && !prefs.coachAlert) {
    return {
      parentSubject: parentTpl.subject,
      coachSubject: coachTpl.subject,
      deliveredVia: "preview_mode",
    };
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey) {
    return {
      parentSubject: parentTpl.subject,
      coachSubject: coachTpl.subject,
      deliveredVia: "preview_mode",
    };
  }

  const fromAddress = getFromAddress();
  const replyToAddress = getCoachReplyTo(coach);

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
            subject: parentTpl.subject,
            html: parentTpl.html,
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
            subject: coachTpl.subject,
            html: coachTpl.html,
          }),
        })
      );
    }

    const responses = await Promise.all(requests);
    if (responses.some((r) => !r.ok)) {
      console.error(
        "Resend rejected booking email:",
        responses.map((r) => r.status)
      );
      return {
        parentSubject: parentTpl.subject,
        coachSubject: coachTpl.subject,
        deliveredVia: "preview_mode",
      };
    }

    return {
      parentSubject: parentTpl.subject,
      coachSubject: coachTpl.subject,
      deliveredVia: "resend_live",
    };
  } catch (err) {
    console.error("Resend email delivery failed:", err);
    return {
      parentSubject: parentTpl.subject,
      coachSubject: coachTpl.subject,
      deliveredVia: "preview_mode",
    };
  }
}

/**
 * 3. Sends Cancellation & Credit Issued (or Coach Refund) email to Parent & Coach.
 * Enforces isProCoach(coach) on the server.
 */
export async function sendCancellationEmail(
  booking: Booking,
  coach: Coach,
  opts?: { creditAmountCents?: number; isCoachRefund?: boolean }
): Promise<{
  deliveredVia: "resend_live" | "preview_mode" | "pro_required";
  parentSubject?: string;
  coachSubject?: string;
}> {
  const tpl = renderCancellationCreditEmail(booking, coach, opts);

  if (!isProCoach(coach)) {
    return {
      deliveredVia: "pro_required",
      parentSubject: tpl.parentSubject,
      coachSubject: tpl.coachSubject,
    };
  }

  const prefs = {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...(coach.notificationSettings || {}),
  };
  if (!prefs.cancellation) {
    return {
      deliveredVia: "preview_mode",
      parentSubject: tpl.parentSubject,
      coachSubject: tpl.coachSubject,
    };
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey) {
    return {
      deliveredVia: "preview_mode",
      parentSubject: tpl.parentSubject,
      coachSubject: tpl.coachSubject,
    };
  }

  const fromAddress = getFromAddress();
  const replyToAddress = getCoachReplyTo(coach);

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
          subject: tpl.parentSubject,
          html: tpl.html,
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
          subject: tpl.coachSubject,
          html: tpl.html,
        }),
      }),
    ]);

    if (!pRes.ok || !cRes.ok) {
      console.error("Resend rejected cancellation email:", {
        parentStatus: pRes.status,
        coachStatus: cRes.status,
      });
      return {
        deliveredVia: "preview_mode",
        parentSubject: tpl.parentSubject,
        coachSubject: tpl.coachSubject,
      };
    }

    return {
      deliveredVia: "resend_live",
      parentSubject: tpl.parentSubject,
      coachSubject: tpl.coachSubject,
    };
  } catch (err) {
    console.error("Resend cancellation email failed:", err);
    return {
      deliveredVia: "preview_mode",
      parentSubject: tpl.parentSubject,
      coachSubject: tpl.coachSubject,
    };
  }
}

/**
 * 4. Sends 24-Hour Lesson Reminder (to Parent).
 * Enforces isProCoach(coach) on the server.
 */
export async function sendLessonReminderEmail(
  booking: Booking,
  coach: Coach,
  location?: GymLocation
): Promise<{
  deliveredVia: "resend_live" | "preview_mode" | "pro_required";
  subject: string;
}> {
  const tpl = renderLessonReminder24hEmail(booking, coach, location);

  if (!isProCoach(coach)) {
    return { deliveredVia: "pro_required", subject: tpl.subject };
  }

  const prefs = {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...(coach.notificationSettings || {}),
  };
  if (!prefs.reminder24h) {
    return { deliveredVia: "preview_mode", subject: tpl.subject };
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (!resendKey) {
    return { deliveredVia: "preview_mode", subject: tpl.subject };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: getFromAddress(),
        to: [booking.contactEmail],
        reply_to: getCoachReplyTo(coach),
        subject: tpl.subject,
        html: tpl.html,
      }),
    });

    if (!res.ok) {
      console.error("Resend rejected 24h reminder:", res.status);
      return { deliveredVia: "preview_mode", subject: tpl.subject };
    }

    return { deliveredVia: "resend_live", subject: tpl.subject };
  } catch (err) {
    console.error("Resend 24h reminder failed:", err);
    return { deliveredVia: "preview_mode", subject: tpl.subject };
  }
}
