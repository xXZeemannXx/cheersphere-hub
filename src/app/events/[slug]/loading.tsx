export function PopUpEventSkeleton() {
  return (
    <div
      className="max-w-5xl mx-auto px-6 sm:px-8 lg:px-10 py-8 sm:py-12 space-y-6"
      role="status"
      aria-label="Loading pop-up clinic"
    >
      {/* Event Header Card Skeleton */}
      <div className="bg-brand-950 rounded-3xl p-6 sm:p-9 shadow-elevated space-y-4">
        <div className="h-8 sm:h-10 w-3/4 max-w-md rounded-xl bg-white/15 animate-pulse motion-reduce:animate-none" />
        <div className="flex flex-wrap items-center gap-3">
          <div className="h-4 w-36 rounded-lg bg-white/15 animate-pulse motion-reduce:animate-none" />
          <div className="h-4 w-32 rounded-lg bg-white/15 animate-pulse motion-reduce:animate-none" />
          <div className="h-4 w-48 rounded-lg bg-white/15 animate-pulse motion-reduce:animate-none" />
        </div>
        <div className="h-4 w-2/3 rounded-lg bg-white/10 animate-pulse motion-reduce:animate-none" />
      </div>

      {/* Section Header Row Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="h-7 w-64 rounded-xl bg-slate-200/80 animate-pulse motion-reduce:animate-none" />
        <div className="h-6 w-36 rounded-full bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
      </div>

      {/* Coach Cards Grid Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {Array.from({ length: 2 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 space-y-4"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-slate-200/70 animate-pulse motion-reduce:animate-none shrink-0" />
              <div className="flex-1 min-w-0 space-y-2 pt-0.5">
                <div className="h-5 w-40 rounded-lg bg-slate-200/80 animate-pulse motion-reduce:animate-none" />
                <div className="h-3.5 w-28 rounded-md bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
                <div className="h-3.5 w-36 rounded-md bg-slate-100 animate-pulse motion-reduce:animate-none" />
              </div>
            </div>

            <div className="h-9 w-full rounded-xl bg-slate-100 animate-pulse motion-reduce:animate-none" />

            <div className="space-y-2">
              <div className="h-3 w-32 rounded-md bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: 5 }).map((_, sIdx) => (
                  <span
                    key={sIdx}
                    className="h-8 w-[74px] rounded-lg bg-slate-200/70 animate-pulse motion-reduce:animate-none"
                  />
                ))}
              </div>
            </div>

            <div className="h-11 w-full rounded-xl bg-slate-200/70 animate-pulse motion-reduce:animate-none" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading pop-up clinic...</span>
    </div>
  );
}

export default function Loading() {
  return <PopUpEventSkeleton />;
}
