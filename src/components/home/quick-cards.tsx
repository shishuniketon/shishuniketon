import { ArrowRight, Award, ClipboardList, FilePenLine, LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { Reveal } from "@/components/motion";
import type { Dict, Lang } from "@/lib/i18n";

/** Four symmetrical quick-access cards overlapping the bottom edge of the hero. */
export function QuickCards({ dict, lang = "bn" }: { dict: Dict; lang?: Lang }) {
  const cards = [
    { href: "/admissions", icon: FilePenLine, title: dict.cardAdmission, sub: dict.cardAdmissionSub || (lang === "en" ? "Apply Play to Class 10" : "Online Admission") },
    { href: "/results", icon: Award, title: dict.results, sub: lang === "bn" ? "ডিজিটাল মার্কশিট ও যাচাই" : "Check Marks & QR Verify" },
    { href: "/login", icon: LayoutDashboard, title: dict.cardDash, sub: dict.cardDashSub || (lang === "en" ? "Student, Guardian & Staff" : "Digital Dashboard") },
    { href: "/notices", icon: ClipboardList, title: dict.cardNotice, sub: dict.cardNoticeSub || (lang === "en" ? "Announcements & Events" : "Notice Board") },
  ];
  return (
    <section className="relative z-10 mx-auto -mt-8 max-w-7xl px-4">
      <ul className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c, i) => (
          <li key={c.href}>
            <Reveal delay={i * 0.04} className="h-full">
              <Link
                href={c.href}
                className="group flex h-full flex-col justify-between rounded-2xl border border-[#D9B25A] bg-[linear-gradient(160deg,#FDF9EC_0%,#F6E9C3_100%)] p-6 shadow-md transition-all duration-200 hover:-translate-y-1 hover:border-[#111111] hover:shadow-xl"
              >
                <div>
                  <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#111111] text-[#F2C230] shadow-xs transition-transform group-hover:scale-105">
                    <c.icon className="h-5 w-5" strokeWidth={1.8} aria-hidden />
                  </span>
                  <span className="block text-lg font-extrabold text-[#111815]">{c.title}</span>
                  {c.sub && <span className="mt-1 block text-sm font-medium text-[#525C57]">{c.sub}</span>}
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#8A6410] group-hover:text-[#111111]">
                  <span>{lang === "bn" ? "প্রবেশ করুন" : "Open"}</span>
                  <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden />
                </span>
              </Link>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}
