"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Send,
  Smartphone,
} from "lucide-react";
import { authFetch } from "@/lib/authFetch";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function PushNotificationToggle({
  audience = "account",
}: {
  audience?: "coach" | "parent" | "account";
}) {
  const [supported, setSupported] = useState(true);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [publicKey, setPublicKey] = useState(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || ""
  );
  const [permission, setPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [subscribed, setSubscribed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
      const iosDetected =
        /iPad|iPhone|iPod/.test(ua) ||
        (typeof navigator !== "undefined" &&
          navigator.platform === "MacIntel" &&
          navigator.maxTouchPoints > 1);
      const standaloneDetected =
        typeof window !== "undefined" &&
        (window.matchMedia("(display-mode: standalone)").matches ||
          Boolean(
            (window.navigator as Navigator & { standalone?: boolean })
              .standalone
          ));

      if (!cancelled) {
        setIsIos(iosDetected);
        setIsStandalone(standaloneDetected);
      }

      const canPush =
        typeof window !== "undefined" &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window;

      if (!canPush) {
        if (!cancelled) {
          setSupported(false);
          setPermission("unsupported");
          setChecking(false);
        }
        return;
      }

      if (!cancelled) {
        setPermission(Notification.permission);
      }

      try {
        const res = await authFetch("/api/push/subscribe");
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            if (typeof data.configured === "boolean") {
              setConfigured(data.configured);
            }
            if (typeof data.publicKey === "string" && data.publicKey) {
              setPublicKey(data.publicKey);
            }
          }
        }
      } catch {
        // Ignore; fallback to env key if present
      }

      try {
        const reg = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
        });
        const existingSub = await reg.pushManager.getSubscription();
        if (!cancelled) {
          setSubscribed(Boolean(existingSub));
        }
      } catch {
        // Service worker registration failed silently
      } finally {
        if (!cancelled) setChecking(false);
      }
    }

    init();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleEnable() {
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      if (!publicKey) {
        setErrorMsg(
          "Push notifications are not configured on the server yet."
        );
        return;
      }

      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        setErrorMsg(
          result === "denied"
            ? "Notifications are blocked in your browser settings. Enable them for cheersphere.net and try again."
            : "Notification permission was dismissed."
        );
        return;
      }

      const reg = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
      });
      await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const subJson = sub.toJSON();
      const res = await authFetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys,
          userAgent:
            typeof navigator !== "undefined" ? navigator.userAgent : "",
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to enable push notifications.");
        return;
      }

      setSubscribed(true);
      setStatusMsg("Push alerts enabled on this device.");
    } catch (err) {
      console.error("Enable push error:", err);
      setErrorMsg("Unable to enable push notifications on this device.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      const endpoint = sub?.endpoint;
      if (sub) {
        await sub.unsubscribe().catch(() => {});
      }
      await authFetch("/api/push/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
      });
      setSubscribed(false);
      setStatusMsg("Push alerts turned off for this device.");
    } catch {
      setErrorMsg("Unable to turn off push notifications.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await authFetch("/api/push/test", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Could not send test alert.");
        return;
      }
      setStatusMsg("Test notification sent! Check your device.");
    } catch {
      setErrorMsg("Could not send test alert.");
    } finally {
      setTesting(false);
    }
  }

  const subtitle =
    audience === "coach"
      ? "Get instant device alerts for new bookings, updates, cancellations, and your morning schedule."
      : audience === "parent"
      ? "Get instant device alerts when lessons are confirmed, updated, cancelled, or coming up soon."
      : "Get instant device alerts for lesson bookings, updates, cancellations, and reminders.";

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6 space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
            {subscribed ? (
              <BellRing className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <Bell className="w-4 h-4 text-brand-600 shrink-0" />
            )}
            Push Notifications
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">{subtitle}</p>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold shrink-0">
          Free for all accounts
        </span>
      </div>

      {isIos && !isStandalone && (
        <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-3 flex items-start gap-2.5 text-xs text-slate-800">
          <Smartphone className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>On iPhone/iPad:</strong> tap <strong>Share</strong> →{" "}
            <strong>Add to Home Screen</strong>, then open CheerSphere from
            your Home Screen to enable push notifications.
          </p>
        </div>
      )}

      {!supported && !(isIos && !isStandalone) && (
        <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
          This browser doesn&apos;t support Web Push notifications. Try opening
          CheerSphere in Safari (iOS 16.4+ Home Screen app), Chrome, or Edge.
        </p>
      )}

      {supported && !configured && (
        <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
          Push notifications are being finalized on the server. Check back
          shortly.
        </p>
      )}

      {supported && permission === "denied" && (
        <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
          Notifications are currently blocked for CheerSphere in your browser or
          device settings. Allow notifications for this site to turn them on.
        </p>
      )}

      {supported && !(isIos && !isStandalone) && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {checking ? (
            <span className="h-10 w-44 rounded-xl bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
          ) : subscribed ? (
            <>
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold min-h-[44px]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Active on this device
              </span>
              <button
                type="button"
                disabled={testing || busy}
                onClick={handleTest}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-brand-200 bg-white hover:bg-brand-50 text-brand-700 text-xs font-bold min-h-[44px] disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {testing ? "Sending..." : "Send Test Alert"}
              </button>
              <button
                type="button"
                disabled={busy || testing}
                onClick={handleDisable}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold min-h-[44px] disabled:opacity-60"
              >
                <BellOff className="w-3.5 h-3.5" />
                {busy ? "Turning off..." : "Turn Off"}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy || !configured || permission === "denied"}
              onClick={handleEnable}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-bold shadow-sm min-h-[44px] disabled:opacity-60"
            >
              <Bell className="w-4 h-4" />
              {busy ? "Enabling..." : "Enable Push Alerts"}
            </button>
          )}
        </div>
      )}

      {statusMsg && (
        <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
          {statusMsg}
        </p>
      )}
      {errorMsg && (
        <p className="text-xs font-semibold text-red-800 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
