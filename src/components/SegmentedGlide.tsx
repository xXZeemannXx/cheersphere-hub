"use client";

interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
}

interface SegmentedGlideProps<T extends string> {
  options: [SegmentedOption<T>, SegmentedOption<T>];
  value: T;
  onChange: (next: T) => void;
  className?: string;
  size?: "sm" | "md";
}

/**
 * 2-option segmented switcher with a silky sliding active pill ("Tab Pill Glide").
 * Respects prefers-reduced-motion via Tailwind `motion-reduce:transition-none`.
 */
export function SegmentedGlide<T extends string>({
  options,
  value,
  onChange,
  className = "",
  size = "md",
}: SegmentedGlideProps<T>) {
  const activeIdx = options[1].value === value ? 1 : 0;

  return (
    <div
      role="group"
      className={`relative inline-grid grid-cols-2 p-1 rounded-xl bg-slate-200/80 select-none ${className}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-white shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{
          transform: activeIdx === 1 ? "translateX(100%)" : "translateX(0%)",
        }}
      />
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`relative z-10 inline-flex items-center justify-center gap-1.5 rounded-lg font-bold transition-colors whitespace-nowrap ${
              size === "sm"
                ? "px-3 py-1.5 text-xs"
                : "px-3.5 py-2 text-xs sm:text-sm"
            } ${
              active
                ? "text-brand-700"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
