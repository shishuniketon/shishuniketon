import { ArrowRight, Eye, FileDown, Hash, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { PublicPage } from "@/components/public-page";
import { goldCard, ResultBand } from "@/components/result-ui";
import { getLang } from "@/lib/i18n";
import { getPublicMeritBoard, listSearchOptions } from "@/lib/results/public";
import { getSystemConfig } from "@/lib/site/school-config";
import { MeritBoard } from "./merit-board";
import { SearchForm } from "./search-form";
import { VerifyTokenBox } from "./verify-box";

export const metadata = { title: "ডিজিটাল ফলাফল · তারাগঞ্জ শিশু নিকেতন" };

const HOW = [
  { icon: Hash, bn: "সাল, শ্রেণি ও পরীক্ষা বেছে রোল/আইডি/নাম দিন", en: "Choose year, class, exam and enter roll, ID or name" },
  { icon: Eye, bn: "১ম, ২য়, ৩য় মেধাতালিকা ও মার্কশিট দেখুন", en: "View class merit rankings (1st, 2nd, 3rd) & marksheet" },
  { icon: FileDown, bn: "লোগো ও ওয়াটারমার্কসহ প্রিন্ট বা PDF নামান", en: "Print or save official PDF with logo & watermark" },
  { icon: ShieldCheck, bn: "QR কোড স্ক্যান করে সত্যতা যাচাই করুন", en: "Verify authenticity with the QR code" },
];

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const reqExam = typeof q.exam === "string" ? q.exam : undefined;
  const reqClass = typeof q.class === "string" ? q.class : undefined;
  const reqSection = typeof q.section === "string" ? q.section : undefined;
  const [lang, { exams, classes, sections, sessions }, cfg] = await Promise.all([getLang(), listSearchOptions(), getSystemConfig()]);
  const board = await getPublicMeritBoard({
    examId: reqExam,
    classId: reqClass,
    sectionId: reqSection,
    includeTokens: !cfg.requireResultVerification,
    requireClassSelection: true,
  });
  const bn = lang === "bn";

  return (
    <>
      <ResultBand
        title={bn ? "ডিজিটাল ফলাফল ও মেধাতালিকা" : "Digital Results & Merit Board"}
        en={bn ? "Digital Results & Transcripts" : "ফলাফল পোর্টাল ও মেধাতালিকা"}
        sub={
          bn
            ? "নিচে প্রকাশিত পরীক্ষার ১ম, ২য়, ৩য় মেধাতালিকা দেখুন অথবা সাল, শ্রেণি ও শাখা বেছে রোল, আইডি বা নাম দিয়ে খুঁজুন।"
            : "Browse class & section merit rankings (1st, 2nd, 3rd) below or search by roll, student ID, or name to download your official PDF marksheet."
        }
      />
      <section className="mx-auto grid max-w-7xl gap-8 px-4 py-10 md:grid-cols-[1.15fr_1fr] md:py-12">
        <div className="rounded-2xl border-2 border-[#C8961E] bg-white p-6 shadow-sm md:p-8">
          <h2 className="text-2xl font-extrabold text-[#111111]">
            {bn ? "ফলাফল খুঁজুন" : "Find Your Result"}{" "}
            {bn && <span lang="en" className="text-base font-semibold text-[#6B4E0E]">Find your result</span>}
          </h2>
          <div className="app-surface mt-5">
            <SearchForm
              lang={lang}
              sessions={sessions}
              exams={exams}
              classes={classes}
              sections={sections}
              requireCode={cfg.requireResultVerification}
            />
          </div>
        </div>

        <aside className="grid content-start gap-5">
          <div className={`${goldCard} p-6`}>
            <h2 className="text-xl font-extrabold text-[#111111]">
              {bn ? "কীভাবে দেখবেন" : "How it works"}{" "}
              {bn && <span lang="en" className="text-sm font-semibold text-[#6B4E0E]">How it works</span>}
            </h2>
            <ol className="mt-4 grid gap-4">
              {HOW.map(({ icon: Icon, bn: bnText, en: enText }, i) => (
                <li key={bnText} className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#111111] text-[#F2C230]">
                    <Icon aria-hidden size={18} strokeWidth={1.7} />
                  </span>
                  <span>
                    <span className="block font-bold text-[#111111]">{i + 1}. {bn ? bnText : enText}</span>
                    {bn && <span lang="en" className="block text-sm text-[#6B4E0E]">{enText}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <VerifyTokenBox lang={lang} />

          <div className="rounded-2xl bg-[#111111] p-6 text-white/85">
            <p className="text-sm leading-7">
              {bn
                ? "অ্যাডমিন প্রকাশ না করা পর্যন্ত কোনো ফলাফল দেখা যায় না। অসম্পূর্ণ বা স্থগিত ফলাফলে ভুল নম্বর নয়, \"ফলাফল স্থগিত\" দেখাবে। শিক্ষার্থী বা অভিভাবক লগইন করলে আগের সব পরীক্ষার ফলাফল ও উন্নতির চার্ট দেখতে পাবেন।"
                : "Results appear only after official publication. Withheld or incomplete marks are clearly marked instead of showing incorrect numbers. Students and guardians can log in to track all past exams."}
            </p>
            <Link href="/login" className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#C8961E] px-4 text-sm font-bold text-[#111111] hover:bg-[#F2C230]">
              {bn ? "শিক্ষার্থী / অভিভাবক পোর্টাল" : "Open Student / Guardian Portal"}
              <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
        </aside>
      </section>

      {board && (
        <MeritBoard
          lang={lang}
          board={board}
          exams={exams.map((e) => ({ id: e.id, name: e.name, classIds: e.classIds }))}
          classes={classes}
          requireVerification={cfg.requireResultVerification}
        />
      )}
    </>
  );
}

export default function ResultsPage({ searchParams }: PageProps<"/results">) {
  return (
    <PublicPage bare>
      <Suspense fallback={<div className="min-h-screen bg-paper" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </PublicPage>
  );
}
