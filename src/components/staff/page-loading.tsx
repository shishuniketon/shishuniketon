/** Placeholder shown while a signed-in page checks the session and loads its data. */
export function PageLoading() {
  return (
    <div role="status" aria-live="polite" className="grid gap-4">
      <span className="sr-only">লোড হচ্ছে…</span>
      <div className="h-7 w-48 animate-pulse rounded-lg bg-[#EBD7A7]" />
      <div className="grid gap-3 md:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-[#F2E5C2]" />)}
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-[#F2E5C2]" />
    </div>
  );
}
