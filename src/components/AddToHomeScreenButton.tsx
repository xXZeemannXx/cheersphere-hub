"use client";

import { useEffect, useState } from "react";
import { Download, Share, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function AddToHomeScreenButton({
  compact = false,
}: {
  compact?: boolean;
}) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [installedMsg, setInstalledMsg] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      Boolean((window.navigator as any).standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent || "";
    setIsIos(/iPad|iPhone|iPod/i.test(ua));

    function onBeforeInstall(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    }

    function onAppInstalled() {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setInstalledMsg(true);
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  // Already running as an installed Home Screen app — hide button
  if (isStandalone && !installedMsg) return null;

  async function handleClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalledMsg(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowInstructions(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? "min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-brand-50 border border-slate-200 hover:border-brand-300 text-slate-700 hover:text-brand-700 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            : "inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-brand-50 border border-slate-200 hover:border-brand-300 text-slate-800 hover:text-brand-700 text-xs sm:text-sm font-semibold shadow-xs transition-colors"
        }
      >
        {deferredPrompt ? (
          <Download className={`${compact ? "w-3.5 h-3.5" : "w-4 h-4"} text-brand-600 shrink-0`} />
        ) : (
          <Smartphone className={`${compact ? "w-3.5 h-3.5" : "w-4 h-4"} text-brand-600 shrink-0`} />
        )}
        <span>
          {installedMsg ? (
            compact ? (
              "Added ✓"
            ) : (
              "Added to Home Screen ✓"
            )
          ) : compact ? (
            <>
              <span className="sm:hidden">Add App</span>
              <span className="hidden sm:inline">Add to Home Screen</span>
            </>
          ) : (
            "Add to Home Screen"
          )}
        </span>
      </button>

      {showInstructions && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-brand-950/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-sm p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/images/cheersphere-logo.png"
                  alt="CheerSphere"
                  className="w-10 h-10 rounded-xl border border-slate-200 object-contain p-1 bg-white"
                />
                <div>
                  <h3 className="font-display font-extrabold text-base text-slate-900">
                    Add CheerSphere App
                  </h3>
                  <p className="text-xs text-slate-500">
                    1-tap access right from your Home Screen
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIos ? (
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-brand-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Tap the{" "}
                    <strong className="inline-flex items-center gap-1 text-slate-900">
                      <Share className="w-3.5 h-3.5 text-brand-600" />
                      Share
                    </strong>{" "}
                    button at the bottom (or top right) of Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-brand-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Scroll down and tap{" "}
                    <strong className="text-slate-900">
                      Add to Home Screen
                    </strong>
                    , then tap <strong className="text-slate-900">Add</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-brand-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Tap the browser menu (<strong>⋮</strong> or{" "}
                    <strong>Share</strong>) in Chrome/Edge.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-brand-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Tap{" "}
                    <strong className="text-slate-900">
                      Install app / Add to Home screen
                    </strong>
                    .
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              className="w-full py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}
