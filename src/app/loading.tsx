export default function Loading() {
  return (
    <div className="max-w-5xl mx-auto px-6 py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
      <div className="w-8 h-8 rounded-full border-[3px] border-brand-200 border-t-brand-600 animate-spin" />
      <p className="text-xs font-semibold tracking-wide text-slate-500">
        Loading...
      </p>
    </div>
  );
}
