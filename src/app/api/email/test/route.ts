import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import { dbGetCoachById } from "@/lib/supabaseDb";
import { COACHES } from "@/lib/data";
import {
  EmailTemplateKey,
  getResendFromAddress,
  isResendConfigured,
  renderAllPreviewTemplates,
} from "@/lib/emailPreviewSample";

export const dynamic = "force-dynamic";

const VALID_TEMPLATES = new Set<EmailTemplateKey>([
  "confirmation",
  "coach_alert",
  "cancellation",
  "reminder",
  "coach_daily_schedule",
  "rescheduled",
]);

export async function GET(request: NextRequest) {
  const auth = await verifyRequestUser(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  if (!auth.isAdmin) {
    return NextResponse.json(
      { error: "Admin authorization required." },
      { status: 403 }
    );
  }

  return NextResponse.json({
    ok: true,
    configured: isResendConfigured(),
    fromAddress: getResendFromAddress(),
  });
}

export async function POST(request: NextRequest) {
  try {
    const auth = await verifyRequestUser(request);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    if (!auth.isAdmin) {
      return NextResponse.json(
        { error: "Admin authorization required." },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      to?: string;
      template?: EmailTemplateKey;
      coachId?: string;
    };

    const to = (body.to || auth.email || "").trim();
    if (!/^\S+@\S+\.\S+$/.test(to)) {
      return NextResponse.json(
        { error: "Please enter a valid recipient email address." },
        { status: 400 }
      );
    }

    const requestedTemplate: EmailTemplateKey =
      body.template && VALID_TEMPLATES.has(body.template)
        ? body.template
        : "confirmation";

    const loadedCoach = body.coachId
      ? await dbGetCoachById(body.coachId)
      : undefined;
    const coach = loadedCoach || COACHES[0];
    const templates = renderAllPreviewTemplates(coach);
    const chosen =
      templates.find((t) => t.key === requestedTemplate) || templates[0];

    const fromAddress = getResendFromAddress();
    const replyTo = coach.replyToEmail?.trim() || coach.email;
    const subject = `[TEST] ${chosen.subject}`;

    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (!resendKey) {
      return NextResponse.json({
        ok: true,
        mode: "preview_only",
        configured: false,
        to,
        from: fromAddress,
        replyTo,
        subject,
        template: chosen.key,
        message:
          "RESEND_API_KEY is not set in Vercel yet — email was not sent. Use Preview All 6 Templates below to inspect the rendered HTML.",
      });
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [to],
        reply_to: replyTo,
        subject,
        html: chosen.html,
      }),
    });

    const resendJson = (await res.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      error?: string;
    };

    if (!res.ok) {
      return NextResponse.json(
        {
          error:
            resendJson.message ||
            resendJson.error ||
            "Resend rejected the test email.",
          resendStatus: res.status,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      mode: "resend_live",
      configured: true,
      resendId: resendJson.id || null,
      to,
      from: fromAddress,
      replyTo,
      subject,
      template: chosen.key,
      message: `Test email sent via Resend to ${to}!`,
    });
  } catch (err) {
    console.error("Admin test email error:", err);
    return NextResponse.json(
      { error: "Unable to send test email." },
      { status: 500 }
    );
  }
}
