import { HelpCircle, Sparkles } from "lucide-react";
import Link from "next/link";

export function PageHeader({
  title,
  subtitle,
  steps,
  backHref,
  backLabel = "ড্যাশবোর্ড",
  actions,
}: {
  title: string;
  subtitle: string;
  steps?: string[];
  backHref?: string;
  backLabel?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          {backHref && (
            <Link href={backHref} className="mb-1 inline-block text-sm font-semibold text-[#6B4E0E] hover:underline">
              ← {backLabel}
            </Link>
          )}
          <h1 className="text-2xl font-extrabold text-[#111111] md:text-3xl">{title}</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[#4A4535] md:text-base">{subtitle}</p>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {steps && steps.length > 0 && (
        <details className="rounded-xl border border-[#D9B25A] bg-[#FDF9EC] px-4 py-3 text-sm open:pb-4">
          <summary className="flex cursor-pointer list-none items-center gap-2 font-bold text-[#6B4E0E]">
            <HelpCircle aria-hidden size={17} />
            সহজ নির্দেশনা: এই পাতায় কীভাবে কাজ করবেন? (ক্লিক করে দেখুন)
          </summary>
          <ol className="mt-3 grid gap-1.5 pl-5 text-[#2B2A25] list-decimal">
            {steps.map((s, i) => (
              <li key={i} className="leading-6">{s}</li>
            ))}
          </ol>
        </details>
      )}
    </header>
  );
}

export function QuickTip({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <aside className="flex items-start gap-3 rounded-xl border border-[#C8961E] bg-[#FBE9B0]/60 p-4 text-sm text-[#2B2A25]">
      <Sparkles aria-hidden size={18} className="mt-0.5 shrink-0 text-[#8A6410]" />
      <div>
        <p className="font-extrabold text-[#111111]">{title}</p>
        <div className="mt-1 leading-6">{children}</div>
      </div>
    </aside>
  );
}

export const panelCard = "rounded-2xl border border-[#D9B25A] bg-[#FDF9EC] p-5 shadow-sm";
export const primaryBtn = "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#111111] px-4 text-sm font-bold text-[#F2C230] hover:bg-[#2B2A25] disabled:opacity-60";
export const goldBtn = "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#C8961E] px-4 text-sm font-bold text-[#111111] hover:bg-[#A97A12] disabled:opacity-60";
export const outlineBtn = "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#C8961E] bg-white px-4 text-sm font-bold text-[#111111] hover:bg-[#F2DA94]";
