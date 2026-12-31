import { ArrowUpRight, Baby, BookOpen, GraduationCap } from "lucide-react";
import Link from "next/link";
import { Reveal } from "@/components/motion";
import type { Dict, Lang } from "@/lib/i18n";

export function AcademicPrograms({ dict, lang = "bn" }: { dict: Dict; lang?: Lang }) {
  const cards = [
    { icon: Baby, title: dict.pre, badge: lang === "bn" ? "প্লে – নার্সারি" : "Play – Nursery", text: dict.preText, href: "/academics#wings" },
    { icon: BookOpen, title: dict.pri, badge: lang === "bn" ? "১ম – ৫ম শ্রেণি" : "Class 1 – 5", text: dict.priText, href: "/academics#wings" },
    { icon: GraduationCap, title: dict.sec, badge: lang === "bn" ? "৬ষ্ঠ – ১০ম (SSC)" : "Class 6 – 10 (SSC)", text: dict.secText, href: "/academics#wings" },
  ];
  return (
    <section className="bg-[linear-gradient(180deg,#FBF5E4_0%,#F3E6C0_100%)] py-16">
      <div className="mx-auto max-w-7xl px-4">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-extrabold text-[#111815] md:text-3xl">{dict.currTitle}</h2>
          <Link href="/academics" className="text-sm font-bold text-[#8A6410] underline underline-offset-2 hover:text-[#111111]">
            {lang === "bn" ? "সব শ্রেণি, রুটিন ও গ্রেডিং →" : "All classes, routines & grading →"}
          </Link>
        </div>
        <ul className="grid gap-5 md:grid-cols-3">
          {cards.map((c, i) => (
            <li key={c.title}>
              <Reveal delay={i * 0.05} className="h-full">
                <article className="flex h-full flex-col rounded-2xl border border-[#D9B25A] bg-[linear-gradient(160deg,#FDF9EC_0%,#F8EFD6_100%)] p-7 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md sm:p-8">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#111111] text-[#F2C230]">
                      <c.icon className="h-6 w-6" strokeWidth={1.6} aria-hidden />
                    </span>
                    <span className="rounded-full border border-[#D9B25A] bg-white px-3 py-1 text-xs font-bold text-[#6B4E0E]">{c.badge}</span>
                  </div>
                  <h3 className="text-xl font-extrabold text-[#111111] md:text-2xl">{c.title}</h3>
                  <p className="mt-2 flex-1 text-base leading-relaxed text-[#4A5550]">{c.text}</p>
                  <Link href={c.href} className="mt-5 inline-flex items-center gap-1 text-[15px] font-bold text-[#8A6410] underline-offset-2 hover:text-[#111111] hover:underline">
                    {dict.viewDetails}
                    <ArrowUpRight size={16} strokeWidth={2} aria-hidden />
                  </Link>
                </article>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
