import { NextRequest, NextResponse } from "next/server";
import { verifyRequestUser } from "@/lib/serverAuth";
import { dbGetCoachById } from "@/lib/supabaseDb";
import { COACHES } from "@/lib/data";
import {
  buildStandalonePreviewHtml,
  getResendFromAddress,
  isResendConfigured,
  renderAllPreviewTemplates,
} from "@/lib/emailPreviewSample";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    const auth = await verifyRequestUser(request);
    if (!auth.ok || !auth.isAdmin) {
      return NextResponse.json(
        {
          error:
            "Admin authorization required for email previews in production.",
        },
        { status: 403 }
      );
    }
  }

  const { searchParams } = new URL(request.url);
  const coachId = searchParams.get("coachId");
  const template = searchParams.get("template");
  const format = searchParams.get("format");

  const loadedCoach = coachId ? await dbGetCoachById(coachId) : undefined;
  const coach = loadedCoach || COACHES[0];
  const templates = renderAllPreviewTemplates(coach);
  const resendConfigured = isResendConfigured();
  const fromAddress = getResendFromAddress();
  const replyTo = coach.replyToEmail?.trim() || coach.email;

  if (format === "json") {
    return NextResponse.json({
      ok: true,
      resendConfigured,
      fromAddress,
      coachName: coach.name,
      replyTo,
      templates,
    });
  }

  if (template) {
    const matched = templates.find((t) => t.key === template);
    if (matched) {
      return new NextResponse(matched.html, {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }
  }

  const modeBadge = resendConfigured
    ? "RESEND_API_KEY detected (live mode)"
    : "Preview fallback mode (RESEND_API_KEY not set)";

  const indexHtml = buildStandalonePreviewHtml(
    templates,
    modeBadge,
    fromAddress
  );

  return new NextResponse(indexHtml, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
