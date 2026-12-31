import { Check } from "lucide-react";

/** Black and gold page band shared by the result screens. */
export function ResultBand({ title, en, sub, children }: { title: string; en?: string; sub?: string; children?: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-[#111111]">
      <span aria-hidden className="absolute inset-y-0 right-0 hidden w-[38%] bg-[linear-gradient(135deg,#F2DA94_0%,#E3BC5C_55%,#EDCE7E_100%)] [clip-path:polygon(7rem_0,100%_0,100%_100%,0_100%)] md:block" />
      <div className="relative mx-auto max-w-7xl px-4 py-10 md:py-14">
        <h1 className="text-3xl font-extrabold text-[#F2C230] md:text-5xl">{title}</h1>
        {en && <p lang="en" className="font-playfair mt-2 text-xl font-bold text-white md:text-2xl">{en}</p>}
        {sub && <p className="mt-4 max-w-xl text-base font-medium leading-relaxed text-white/85 md:text-lg">{sub}</p>}
        <div aria-hidden className="mt-5 h-1 w-20 rounded bg-[#C8961E]" />
        {children}
      </div>
    </section>
  );
}

export const goldCard = "rounded-2xl border border-[#D9B25A] bg-[linear-gradient(160deg,#FDF9EC_0%,#F6E9C3_100%)] shadow-sm";

const PILL: Record<string, { bn: string; cls: string }> = {
  draft: { bn: "খসড়া", cls: "bg-[#EFEAD9] text-[#4A4535]" },
  mark_collection: { bn: "নম্বর সংগ্রহ", cls: "bg-[#FBE9B0] text-[#6B4E0E]" },
  review: { bn: "পর্যালোচনা", cls: "bg-[#F2DA94] text-[#5A410B]" },
  approved: { bn: "অনুমোদিত", cls: "bg-[#C8961E] text-[#111111]" },
  published: { bn: "প্রকাশিত", cls: "bg-[#111111] text-[#F2C230]" },
  pending: { bn: "শুরু হয়নি", cls: "bg-[#EFEAD9] text-[#4A4535]" },
  submitted: { bn: "জমা", cls: "bg-[#F2DA94] text-[#5A410B]" },
};
export function StatusPill({ status }: { status: string }) {
  const p = PILL[status] ?? { bn: status, cls: "bg-[#EFEAD9] text-[#4A4535]" };
  return <span className={`inline-flex rounded-full px-3 py-0.5 text-xs font-bold ${p.cls}`}>{p.bn}</span>;
}

const FLOW = ["draft", "mark_collection", "review", "approved", "published"] as const;
/** Exam pipeline: খসড়া → নম্বর সংগ্রহ → পর্যালোচনা → অনুমোদিত → প্রকাশিত. */
export function Pipeline({ status }: { status: string }) {
  const at = FLOW.indexOf(status as (typeof FLOW)[number]);
  return (
    <ol className="flex flex-wrap items-center gap-2">
      {FLOW.map((s, i) => (
        <li key={s} className="flex items-center gap-2">
          <span className={`flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-bold ${i < at ? "bg-[#C8961E] text-[#111111]" : i === at ? "bg-[#111111] text-[#F2C230]" : "bg-[#EFEAD9] text-[#8A8472]"}`}>
            {i < at && <Check aria-hidden size={13} strokeWidth={3} />}
            {PILL[s].bn}
          </span>
          {i < FLOW.length - 1 && <span aria-hidden className="h-px w-5 bg-[#D9B25A]" />}
        </li>
      ))}
    </ol>
  );
}

export function Meter({ done, total, danger }: { done: number; total: number; danger?: boolean }) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div className="flex items-center gap-2" role="img" aria-label={`${pct}%`}>
      <div className="h-2 w-24 overflow-hidden rounded-full bg-[#EFEAD9]">
        <div className={`h-full rounded-full ${danger ? "bg-danger" : "bg-[#C8961E]"}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs font-semibold tabular-nums">{done}/{total}</span>
    </div>
  );
}
