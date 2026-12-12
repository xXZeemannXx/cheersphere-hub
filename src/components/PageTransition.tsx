"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Flicker-free route wrapper with a sleek native-style top loading bar.
 * Starts smoothly the instant an internal link is tapped and completes cleanly
 * when the destination route finishes rendering (no opacity: 0 blank flash).
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trickleRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function clearTimers() {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (trickleRef.current) clearInterval(trickleRef.current);
  }

  // Complete progress bar whenever pathname finishes changing
  useEffect(() => {
    clearTimers();
    if (visible) {
      setProgress(100);
      timerRef.current = setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 220);
    }
    return () => clearTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Listen for internal link taps so the top loading bar responds immediately
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:") ||
        href.startsWith("webcal:") ||
        anchor.target === "_blank"
      ) {
        return;
      }
      try {
        const dest = new URL(href, window.location.origin);
        if (dest.origin !== window.location.origin) return;
        if (dest.pathname === window.location.pathname) return;
      } catch {
        return;
      }

      clearTimers();
      setVisible(true);
      setProgress(28);
      trickleRef.current = setInterval(() => {
        setProgress((prev) => (prev < 84 ? prev + 9 : prev));
      }, 180);
      // Safety auto-hide if route change is cancelled
      timerRef.current = setTimeout(() => {
        clearTimers();
        setVisible(false);
        setProgress(0);
      }, 6000);
    }

    document.addEventListener("click", handleClick, true);
    return () => {
      document.removeEventListener("click", handleClick, true);
      clearTimers();
    };
  }, []);

  return (
    <>
      {visible && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 z-[70] h-[3px] bg-brand-100/60 pointer-events-none"
        >
          <div
            className="h-full bg-gradient-to-r from-brand-500 via-brand-600 to-sky-400 transition-all duration-200 ease-out shadow-[0_0_8px_rgba(37,99,235,0.5)]"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}
      {children}
    </>
  );
}
