import { ArrowRight, Calendar, Paperclip, Quote } from "lucide-react";
import Link from "next/link";
import { Reveal } from "@/components/motion";
import type { Dict, Lang } from "@/lib/i18n";
import type { HomeData } from "@/lib/site/home";
import { DEFAULT_SYSTEM_CONFIG, type SystemConfig } from "@/lib/site/school-config";
import { Crest, digits } from "./navbar";

const day = (iso: string, lang: Lang) => new Date(iso).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "short" });

const WELCOME: Record<Lang, string> = {
  bn: "তারাগঞ্জ শিশু নিকেতন, তারাগঞ্জ, রংপুর। প্লে থেকে দশম শ্রেণি (SSC) পর্যন্ত পাঠদান। ভর্তি, উপস্থিতি, রুটিন ও ডিজিটাল ফলাফল এখন এক প্ল্যাটফর্মে।",
  en: "Taragonj Shishu Niketon, Taragonj, Rangpur. Teaching from Play to Class 10 (SSC). Admissions, attendance, routines and digital results in one place.",
};

const CAT_LABEL: Record<Lang, Record<string, string>> = {
  bn: { general: "সাধারণ", exam: "পরীক্ষা", admission: "ভর্তি", holiday: "ছুটি", urgent: "জরুরি" },
  en: { general: "General", exam: "Exam", admission: "Admission", holiday: "Holiday", urgent: "Urgent" },
};

/** Two balanced columns: Head teacher message (or institutional welcome) & latest notices/events. */
export function MessageAndNotices({ data, dict, lang, cfg = DEFAULT_SYSTEM_CONFIG }: { data: HomeData; dict: Dict; lang: Lang; cfg?: SystemConfig }) {
  const s = data.settings;
  const schoolName = lang === "bn" ? cfg.schoolNameBn : cfg.schoolNameEn;
  const rows = [
    ...data.notices.map((n) => ({
      key: n.id,
      date: n.published_at,
      title: n.title,
      badge: CAT_LABEL[lang][n.category] ?? n.category,
      href: n.file_path && (n.file_path.startsWith("https://") || n.file_path.startsWith("/")) ? n.file_path : undefined,
      isEvent: false,
    })),
    ...(s.showEvents === false
      ? []
      : data.events.map((e) => ({
          key: e.id,
          date: e.starts_on,
          title: e.title,
          badge: lang === "bn" ? "অনুষ্ঠান" : "Event",
          href: undefined as string | undefined,
          isEvent: true,
        }))),
  ].slice(0, 4);
  const hasMessage = !!s.headMessage?.trim();

  return (
    <section className="bg-[#FDF9EC] py-16">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 lg:grid-cols-12">
        <Reveal className="lg:col-span-6">
          <div className="h-full rounded-2xl border border-[#E8D49A] bg-[linear-gradient(135deg,#F6EAC8_0%,#EFDDA6_100%)] p-7 shadow-sm sm:p-8">
            <h2 className="mb-6 text-2xl font-extrabold text-[#111815] md:text-3xl">{dict.headMsg}</h2>
            {hasMessage ? (
              <div className={`grid gap-6 ${s.headPhoto ? "sm:grid-cols-[180px_1fr]" : ""}`}>
                {s.headPhoto && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.headPhoto} alt={s.headName ?? dict.headDefault} className="aspect-[4/5] w-full max-w-[180px] rounded-xl object-cover ring-1 ring-[#D9B25A]" />
                )}
                <div className="flex flex-col gap-5">
                  <blockquote>
                    <Quote size={22} strokeWidth={1.5} aria-hidden className="mb-2 text-accent" />
                    <p className="whitespace-pre-line text-base leading-8 text-[#1F2420] sm:text-[17px]">{s.headMessage}</p>
                  </blockquote>
                  <div>
                    {s.headName && <p className="font-bold text-[#111111]">{s.headName}</p>}
                    <p className="text-sm font-semibold text-[#6B4E0E]">{s.headTitle || dict.headDefault}</p>
                    <Link href="/about" className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-md bg-[#111111] px-5 text-sm font-bold text-[#F2C230] transition-colors hover:bg-[#2A2A2A]">
                      {dict.readMore} <ArrowRight size={15} aria-hidden />
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid items-center gap-6 sm:grid-cols-[175px_1fr]">
                <div className="flex aspect-[4/5] w-full max-w-[175px] flex-col items-center justify-center gap-3 rounded-xl bg-[#111111] p-4 text-center text-white ring-1 ring-[#C8961E]/70">
                  <Crest src={s.logo} name={schoolName} />
                  <span className="text-sm font-bold leading-snug">{schoolName}</span>
                  <span className="text-xs font-semibold text-[#E3BC5C]">EIIN: {digits(cfg.eiin, lang)}</span>
                </div>
                <div className="flex flex-col gap-5">
                  <p className="whitespace-pre-line text-base leading-8 text-[#1F2420] sm:text-[17px]">{s.welcome?.trim() || WELCOME[lang]}</p>
                  <div className="flex flex-wrap gap-3">
                    <Link href="/about" className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#111111] px-5 text-sm font-bold text-[#F2C230] transition-colors hover:bg-[#2A2A2A]">
                      {dict.readMore} <ArrowRight size={15} aria-hidden />
                    </Link>
                    <Link href="/academics" className="inline-flex h-10 items-center rounded-md border border-[#C8961E] bg-white/75 px-4 text-sm font-bold text-[#6B4E0E] hover:bg-white">
                      {dict.academics}
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        </Reveal>

        <Reveal delay={0.06} className="lg:col-span-6">
          <div className="flex h-full flex-col rounded-2xl border border-[#E8D49A] bg-white p-7 shadow-sm sm:p-8">
            <div className="mb-2 flex items-end justify-between gap-3 border-b border-[#EFEAD9] pb-4">
              <h2 className="text-2xl font-extrabold text-[#111815] md:text-3xl">{dict.latest}</h2>
              <Link href="/notices" className="shrink-0 text-sm font-bold text-[#8A6410] underline underline-offset-2 hover:text-[#111111]">
                {dict.allNotices} →
              </Link>
            </div>
            {rows.length === 0 ? (
              <div className="mt-4 flex flex-1 flex-col justify-between gap-5">
                <p className="rounded-xl border border-[#EFEAD9] bg-[#FDF9EC] p-4 text-sm leading-7 text-[#4A4535]">
                  {lang === "bn"
                    ? "বিদ্যালয়ের সাম্প্রতিক বিজ্ঞপ্তি, পরীক্ষার তারিখ ও ছুটির নোটিশ প্রকাশিত হলে এখানে দেখা যাবে।"
                    : "New school circulars, exam dates and holiday notices appear here as soon as they are published."}
                </p>
                <div className="grid gap-2.5 text-sm sm:grid-cols-2">
                  <Link href="/admissions" className="flex items-center justify-between rounded-xl border border-[#E8D49A] bg-[#FDF9EC] px-4 py-3 font-bold text-[#111111] hover:border-[#C8961E]">
                    <span>{dict.cardAdmission}</span>
                    <ArrowRight size={15} className="text-[#8A6410]" aria-hidden />
                  </Link>
                  <Link href="/results" className="flex items-center justify-between rounded-xl border border-[#E8D49A] bg-[#FDF9EC] px-4 py-3 font-bold text-[#111111] hover:border-[#C8961E]">
                    <span>{dict.results}</span>
                    <ArrowRight size={15} className="text-[#8A6410]" aria-hidden />
                  </Link>
                  <Link href="/academics" className="flex items-center justify-between rounded-xl border border-[#E8D49A] bg-[#FDF9EC] px-4 py-3 font-bold text-[#111111] hover:border-[#C8961E]">
                    <span>{dict.academics}</span>
                    <ArrowRight size={15} className="text-[#8A6410]" aria-hidden />
                  </Link>
                  <Link href="/login" className="flex items-center justify-between rounded-xl border border-[#E8D49A] bg-[#FDF9EC] px-4 py-3 font-bold text-[#111111] hover:border-[#C8961E]">
                    <span>{dict.login}</span>
                    <ArrowRight size={15} className="text-[#8A6410]" aria-hidden />
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="mt-2 divide-y divide-[#EFEAD9]">
                {rows.map((r) => (
                  <li key={r.key} className="grid grid-cols-[4.75rem_1fr] gap-4 py-4">
                    <span className="self-start rounded-lg border border-[#E8D49A] bg-[#FDF9EC] px-2 py-2 text-center leading-tight text-[#8A6410]">
                      <span className="block text-sm font-bold">{r.date ? day(r.date, lang) : "—"}</span>
                      <span className="block text-xs text-muted">{r.date ? digits(new Date(r.date).getFullYear(), lang) : ""}</span>
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F6EAC8] px-2.5 py-0.5 text-[11px] font-bold text-[#6B4E0E]">
                          {r.isEvent && <Calendar size={11} aria-hidden />}
                          {r.badge}
                        </span>
                      </div>
                      <Link href="/notices" className="mt-1 block font-bold leading-snug text-[#111111] hover:text-[#8A6410] hover:underline">
                        {r.title}
                      </Link>
                      {r.href && (
                        <a href={r.href} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#8A6410] underline-offset-2 hover:underline">
                          <Paperclip size={13} strokeWidth={1.8} aria-hidden />
                          {dict.attachment}
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
