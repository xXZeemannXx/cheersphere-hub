"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, Eye, Mail, Send, ShieldCheck } from "lucide-react";

type EmailTemplateKey =
  | "confirmation"
  | "coach_alert"
  | "cancellation"
  | "reminder"
  | "coach_daily_schedule"
  | "rescheduled";

interface PreviewTemplate {
  key: EmailTemplateKey;
  label: string;
  shortLabel: string;
  subject: string;
  html: string;
}

interface AdminEmailTesterCardProps {
  coachId: string;
  coachName: string;
  defaultRecipient: string;
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

const TEMPLATE_OPTIONS: { key: EmailTemplateKey; label: string }[] = [
  { key: "confirmation", label: "Booking Confirmation (Parent)" },
  { key: "coach_alert", label: "Coach Booking Alert" },
  { key: "cancellation", label: "Cancellation Notice" },
  { key: "reminder", label: "Lesson Reminder (Smart Timing)" },
  { key: "coach_daily_schedule", label: "Coach Morning Schedule Digest" },
  { key: "rescheduled", label: "Lesson Time Updated (Reschedule)" },
];

export function AdminEmailTesterCard({
  coachId,
  coachName,
  defaultRecipient,
  authFetch,
}: AdminEmailTesterCardProps) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [fromAddress, setFromAddress] = useState<string>(
    "CheerSphere <bookings@cheersphere.net>"
  );
  const [template, setTemplate] = useState<EmailTemplateKey>("confirmation");
  const [recipient, setRecipient] = useState<string>(
    defaultRecipient || "sorriv@gmail.com"
  );
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{
    kind: "live" | "preview" | "error";
    text: string;
    detail?: string;
  } | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [templates, setTemplates] = useState<PreviewTemplate[]>([]);
  const [activePreviewKey, setActivePreviewKey] =
    useState<EmailTemplateKey>("confirmation");

  useEffect(() => {
    let active = true;
    authFetch("/api/email/test")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setConfigured(Boolean(data.configured));
        if (typeof data.fromAddress === "string" && data.fromAddress) {
          setFromAddress(data.fromAddress);
        }
      })
      .catch(() => {
        // Leave badge unknown quietly if status check fails
      });
    return () => {
      active = false;
    };
  }, [authFetch]);

  async function handleSendTest() {
    setSending(true);
    setResult(null);
    try {
      const res = await authFetch("/api/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: recipient.trim(),
          template,
          coachId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResult({
          kind: "error",
          text: data.error || "Could not send test email.",
        });
        return;
      }
      if (data.mode === "resend_live") {
        setConfigured(true);
        setResult({
          kind: "live",
          text: data.message || `Test email sent via Resend to ${recipient}!`,
          detail: data.resendId ? `Resend ID: ${data.resendId}` : undefined,
        });
      } else {
        setConfigured(false);
        setResult({
          kind: "preview",
          text:
            data.message ||
            "RESEND_API_KEY is not set in Vercel yet — preview mode only.",
          detail: data.subject ? `Subject: ${data.subject}` : undefined,
        });
      }
    } catch {
      setResult({
        kind: "error",
        text: "Network error sending test email.",
      });
    } finally {
      setSending(false);
    }
  }

  async function loadPreviews(): Promise<PreviewTemplate[] | null> {
    setLoadingPreview(true);
    setPreviewError(null);
    try {
      const res = await authFetch(
        `/api/email/preview?format=json&coachId=${encodeURIComponent(coachId)}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(data.templates)) {
        setPreviewError(data.error || "Could not load email previews.");
        return null;
      }
      setTemplates(data.templates as PreviewTemplate[]);
      if (typeof data.resendConfigured === "boolean") {
        setConfigured(data.resendConfigured);
      }
      return data.templates as PreviewTemplate[];
    } catch {
      setPreviewError("Network error loading email previews.");
      return null;
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleTogglePreview() {
    if (previewOpen) {
      setPreviewOpen(false);
      return;
    }
    setPreviewOpen(true);
    await loadPreviews();
  }

  async function handleOpenFullPage() {
    const loaded = templates.length > 0 ? templates : await loadPreviews();
    if (!loaded || loaded.length === 0) return;

    const escapeAttr = (v: string) =>
      v
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const escapeHtml = (v: string) =>
      v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    const modeBadge = configured
      ? "RESEND_API_KEY detected (live mode)"
      : "Preview fallback mode (RESEND_API_KEY not set)";

    const html = `<!DOCTYPE html>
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
    <h1 style="margin:0 0 6px;font-size:22px;">CheerSphere Transactional Email Previews (${escapeHtml(coachName)})</h1>
    <p style="margin:0;font-size:13px;color:#475569;">${escapeHtml(modeBadge)} &middot; From: <code>${escapeHtml(fromAddress)}</code></p>
  </div>
  <div class="grid">
    ${loaded
      .map(
        (tpl) => `<div class="card">
      <h2>${escapeHtml(tpl.label)}</h2>
      <p>Subject: ${escapeHtml(tpl.subject)}</p>
      <iframe sandbox="allow-same-origin" srcdoc="${escapeAttr(tpl.html)}"></iframe>
    </div>`
      )
      .join("\n")}
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  const activeTpl =
    templates.find((t) => t.key === activePreviewKey) || templates[0];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-brand-600 shrink-0" />
            Admin Email Tester &amp; Previews
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Preview or send a sample transactional email for {coachName} from{" "}
            <span className="font-mono text-slate-700">{fromAddress}</span>
          </p>
        </div>

        {configured === true && (
          <span className="inline-flex items-center self-start sm:self-auto px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
            Resend Live
          </span>
        )}
        {configured === false && (
          <span className="inline-flex items-center self-start sm:self-auto px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
            Preview Mode · RESEND_API_KEY not set
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700">
            Template
          </label>
          <select
            value={template}
            onChange={(e) => setTemplate(e.target.value as EmailTemplateKey)}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            {TEMPLATE_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700">
            Recipient email
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="email"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="you@example.com"
              className="w-full min-h-[44px] pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          disabled={sending}
          onClick={handleSendTest}
          className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold shadow-sm disabled:opacity-70 transition-colors"
        >
          <Send className="w-4 h-4 shrink-0" />
          {sending ? "Sending..." : "Send Test Email"}
        </button>

        <button
          type="button"
          disabled={loadingPreview}
          onClick={handleTogglePreview}
          className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-200 text-sm font-bold disabled:opacity-70 transition-colors"
        >
          <Eye className="w-4 h-4 shrink-0" />
          {loadingPreview
            ? "Loading previews..."
            : previewOpen
            ? "Hide Email Previews"
            : "Preview All 6 Templates"}
        </button>
      </div>

      {result && (
        <div
          className={`text-xs font-semibold px-3.5 py-2.5 rounded-xl border space-y-0.5 ${
            result.kind === "live"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : result.kind === "preview"
              ? "bg-amber-50 text-amber-900 border-amber-200"
              : "bg-red-50 text-red-800 border-red-200"
          }`}
        >
          <p>{result.text}</p>
          {result.detail && (
            <p className="font-mono text-[11px] opacity-80">{result.detail}</p>
          )}
        </div>
      )}

      {previewOpen && (
        <div className="pt-2 border-t border-slate-200/80 space-y-3">
          {previewError && (
            <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-xl">
              {previewError}
            </p>
          )}

          {templates.length > 0 && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {templates.map((tpl) => {
                    const active = tpl.key === activePreviewKey;
                    return (
                      <button
                        key={tpl.key}
                        type="button"
                        onClick={() => setActivePreviewKey(tpl.key)}
                        className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                          active
                            ? "bg-brand-600 text-white border-brand-600"
                            : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {tpl.shortLabel}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleOpenFullPage}
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Full Page
                </button>
              </div>

              {activeTpl && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                    <span className="font-bold text-slate-800">Subject:</span>{" "}
                    {activeTpl.subject}
                  </p>
                  <iframe
                    title={activeTpl.label}
                    srcDoc={activeTpl.html}
                    sandbox="allow-same-origin"
                    className="w-full h-[460px] rounded-xl border border-slate-200 bg-slate-50"
                  />
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
