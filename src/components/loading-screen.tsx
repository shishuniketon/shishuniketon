/** Full-page loading animation: spinning crest ring + school colours. */
export function LoadingScreen({ label = "লোড হচ্ছে…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="grid min-h-[60vh] place-items-center bg-[#FBF5E4]"
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden className="flex flex-col items-center gap-5">
        <div className="relative h-28 w-28 sm:h-32 sm:w-32">
          <span className="absolute inset-0 animate-spin rounded-full border-4 border-[#E4DFD3] border-t-[#C8961E]" />
          <span className="absolute inset-3 overflow-hidden rounded-full border border-[#D9B25A]/70 bg-white p-1.5 shadow-md">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="" className="h-full w-full animate-pulse object-contain" />
          </span>
        </div>
        <p className="text-sm font-bold tracking-wide text-[#8A6410]">{label}</p>
        <div className="flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="h-2 w-2 animate-bounce rounded-full bg-[#C8961E]"
              style={{ animationDelay: `${i * 0.15}s` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Inline skeleton used inside Suspense fallbacks. */
export function LoadingSkeleton() {
  return (
    <div role="status" aria-live="polite" className="mx-auto grid w-full max-w-7xl gap-4 px-4 py-8">
      <span className="sr-only">লোড হচ্ছে…</span>
      <div aria-hidden className="grid gap-4">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 animate-pulse rounded-full bg-[#EBD7A7]" />
          <div className="grid flex-1 gap-2">
            <div className="h-5 w-48 animate-pulse rounded bg-[#E4DFD3]" />
            <div className="h-3 w-32 animate-pulse rounded bg-[#E4DFD3]" />
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-[#F2E5C2]" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-2xl bg-[#F2E5C2]" />
      </div>
    </div>
  );
}
