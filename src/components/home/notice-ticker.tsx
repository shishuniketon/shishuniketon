import { Bell } from "lucide-react";
import Link from "next/link";
import type { Dict, Lang } from "@/lib/i18n";
import type { HomeData } from "@/lib/site/home";
import { DEFAULT_SYSTEM_CONFIG, type SystemConfig } from "@/lib/site/school-config";
import { digits } from "./navbar";

/** Scrolling announcement bar. Shows open admission, ticker notices, or standing welcome & portal shortcuts. */
export function NoticeTicker({ data, dict, lang, cfg = DEFAULT_SYSTEM_CONFIG }: { data: Pick<HomeData, "admission" | "notices">; dict: Dict; lang: Lang; cfg?: SystemConfig }) {
  const schoolName = lang === "bn" ? cfg.schoolNameBn : cfg.schoolNameEn;
  const items: { text: string; href: string }[] = [];
  if (data.admission) items.push({ text: `${dict.admissionOpen}: ${data.admission.name}`, href: "/admissions" });
  for (const n of data.notices.filter((x) => x.is_ticker).slice(0, 4)) items.push({ text: n.title, href: "/notices" });
  if (items.length === 0) {
    items.push(
      {
        text: lang === "bn"
          ? `${schoolName} (EIIN: ${digits(cfg.eiin, lang)}) — প্লে থেকে দশম শ্রেণি (SSC) পর্যন্ত মানসম্মত পাঠদান`
          : `Welcome to ${schoolName} (EIIN: ${cfg.eiin}) — Play to Class 10 (SSC)`,
        href: "/about",
      },
      {
        text: lang === "bn"
          ? "অনলাইন ভর্তি আবেদন ও ডিজিটাল রেজাল্ট পোর্টাল চালু রয়েছে — বিস্তারিত দেখতে ক্লিক করুন"
          : "Online admission and digital result portal are open — click to view details",
        href: "/results",
      },
    );
  } else if (items.length === 1) {
    items.push({
      text: lang === "bn" ? "ডিজিটাল ফলাফল ও মার্কশিট দেখতে ভিজিট করুন" : "Check digital results & verified marksheets online",
      href: "/results",
    });
  }

  const row = (suffix: string) => (
    <ul className="flex shrink-0 items-center" aria-hidden={suffix === "b" ? true : undefined}>
      {items.map((i) => (
        <li key={i.text + suffix} className="flex items-center">
          <Link href={i.href} tabIndex={suffix === "b" ? -1 : undefined} className="whitespace-nowrap px-5 text-sm font-medium text-[#111815] hover:text-[#8A6410] hover:underline">
            {i.text}
          </Link>
          <span aria-hidden className="text-[#C8961E]">•</span>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="ticker fade-in border-b border-[#E2DDD0] bg-[#EFECE4] py-2" role="region" aria-label={dict.announce}>
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4">
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#111111] px-3 py-1 text-xs font-bold text-[#F2C230]">
          <Bell size={13} strokeWidth={2} aria-hidden />
          <span>{dict.announce}</span>
        </span>
        <div className="min-w-0 flex-1 overflow-hidden">
          <div className="ticker-track">
            {row("a")}
            {row("b")}
          </div>
        </div>
      </div>
    </div>
  );
}
