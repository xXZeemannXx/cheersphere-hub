"use client";

import { useEffect, useRef, useState } from "react";

interface HoldToConfirmButtonProps {
  label: string;
  holdingLabel?: string;
  durationMs?: number;
  disabled?: boolean;
  className?: string;
  onConfirm: () => void;
  icon?: React.ReactNode;
  ariaLabel?: string;
}

/**
 * High-craft press-and-hold destructive button (mouse, touch, and keyboard accessible).
 * Fills a smooth red progress bar over `durationMs` so accidental taps never trigger cancellation/deletion.
 */
export function HoldToConfirmButton({
  label,
  holdingLabel = "Hold...",
  durationMs = 750,
  disabled = false,
  className = "",
  onConfirm,
  icon,
  ariaLabel,
}: HoldToConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const firedRef = useRef(false);

  function cancelHold() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHolding(false);
    setProgress(0);
  }

  function startHold() {
    if (disabled) return;
    firedRef.current = false;
    setHolding(true);
    startRef.current = performance.now();

    function tick(now: number) {
      const pct = Math.min(100, ((now - startRef.current) / durationMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        if (!firedRef.current) {
          firedRef.current = true;
          cancelHold();
          onConfirm();
        }
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    }

    rafRef.current = requestAnimationFrame(tick);
  }

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel || `${label} (press and hold to confirm)`}
      title="Press and hold to confirm"
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        startHold();
      }}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onPointerLeave={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          cancelHold();
        }
      }}
      className={`relative overflow-hidden select-none touch-none transition-transform active:scale-[0.97] ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 bg-red-600/20 transition-none"
        style={{ width: `${progress}%` }}
      />
      <span className="relative z-10 inline-flex items-center gap-1">
        {icon}
        {holding ? holdingLabel : label}
      </span>
    </button>
  );
}
