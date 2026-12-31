import { ArrowRight, Baby, BookOpen, CalendarDays, GraduationCap, Layers, Scale } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { digits } from "@/components/home/navbar";
import { Card, PublicPage } from "@/components/public-page";
import { ResultBand } from "@/components/result-ui";
import { DEFAULT_GRADE_SCALE } from "@/lib/grading/types";
import { getLang, t, type Lang } from "@/lib/i18n";
import { DAYS_BN, listRoutines } from "@/lib/services/routines";
import { getAcademicStructure, getPageBody } from "@/lib/site/pages";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { RoutineExplorer, type PublicClassRoutine, type PublicExamRoutine } from "./routine-explorer";

export const metadata = { title: "একাডেমিক ও শিক্ষাক্রম · তারাগঞ্জ শিশু নিকেতন" };

const EVAL_LABEL: Record<Lang, Record<"gpa" | "marks" | "comment", string>> = {
  bn: { comment: "মন্তব্যভিত্তিক মূল্যায়ন", marks: "নম্বরভিত্তিক", gpa: "GPA গ্রেডিং পদ্ধতি" },
  en: { comment: "Descriptive Evaluation", marks: "Marks Based", gpa: "GPA Grading Scale" },
};

const WINGS: Record<Lang, { id: string; icon: typeof Baby; badge: string; title: string; text: string }[]> = {
  bn: [
    { id: "pre-primary", icon: Baby, badge: "প্লে ও নার্সারি", title: "প্রাক-প্রাথমিক স্তর", text: "আনন্দদায়ক পরিবেশে বর্ণমালা, সংখ্যা, ছড়া, হাতের লেখা ও সামাজিক আচরণের হাতেখড়ি।" },
    { id: "primary", icon: BookOpen, badge: "১ম – ৫ম শ্রেণি", title: "প্রাথমিক স্তর", text: "বাংলা, ইংরেজি, গণিত, বিজ্ঞান ও ধর্মীয়/নৈতিক শিক্ষায় শক্ত ভিত্তি ও নিয়মিত শ্রেণি মূল্যায়ন।" },
    { id: "secondary", icon: GraduationCap, badge: "৬ষ্ঠ – ১০ম শ্রেণি (SSC)", title: "মাধ্যমিক স্তর", text: "বোর্ড সিলেবাস অনুযায়ী পাঠদান ও নবম–দশম শ্রেণিতে বিজ্ঞান, মানবিক ও ব্যবসায় শিক্ষা বিভাগ।" },
  ],
  en: [
    { id: "pre-primary", icon: Baby, badge: "Play & Nursery", title: "Pre-Primary Wing", text: "Foundational literacy, numeracy, art and guided play in a nurturing classroom environment." },
    { id: "primary", icon: BookOpen, badge: "Class 1 – 5", title: "Primary Wing", text: "Strong fundamentals in Bangla, English, Mathematics, Science and moral studies with continuous feedback." },
    { id: "secondary", icon: GraduationCap, badge: "Class 6 – 10 (SSC)", title: "Secondary Wing", text: "Board-aligned curriculum with specialized Science, Humanities and Business Studies streams in Class 9–10." },
  ],
};

async function Body() {
  const db = supabaseAdmin();
  const [lang, page, { classes, groups, subjects, sections }, routines, holidays] = await Promise.all([
    getLang(),
    getPageBody("academics"),
    getAcademicStructure(),
    listRoutines(db, { publishedOnly: true }),
    db
      .from("holidays")
      .select("on_date, title")
      .order("on_date")
      .limit(30)
      .then((r) => (r.error ? [] : (r.data ?? [])), () => []),
  ]);
  const d = t(lang);
  const bn = lang === "bn";
  const nm = (x?: { name: string; name_bn: string | null } | null) => (!x ? "" : bn ? x.name_bn || x.name : x.name);
  const dayLabel = (k: string | null) => (bn ? DAYS_BN.find((x) => x.key === k)?.label ?? k ?? "—" : k ? k.charAt(0).toUpperCase() + k.slice(1) : "—");

  const classRoutines: PublicClassRoutine[] = routines
    .filter((r) => r.kind === "class")
    .map((r) => ({
      id: r.id,
      classId: r.class_id,
      className: nm(r.classes) || "—",
      sectionName: r.sections ? nm(r.sections) : null,
      dayKey: r.day_of_week,
      dayLabel: dayLabel(r.day_of_week),
      startTime: r.start_time,
      endTime: r.end_time,
      subjectName: r.subjects ? nm(r.subjects) : r.subject_name || "—",
      teacherName: r.teachers?.profiles?.full_name ?? null,
    }));

  const examRoutines: PublicExamRoutine[] = routines
    .filter((r) => r.kind === "exam")
    .map((r) => ({
      id: r.id,
      classId: r.class_id,
      className: nm(r.classes) || "—",
      examDate: r.exam_date,
      startTime: r.start_time,
      endTime: r.end_time,
      subjectName: r.subjects ? nm(r.subjects) : r.subject_name || "—",
    }));

  const fallbackClasses = bn
    ? ["প্লে", "নার্সারি", "প্রথম শ্রেণি", "দ্বিতীয় শ্রেণি", "তৃতীয় শ্রেণি", "চতুর্থ শ্রেণি", "পঞ্চম শ্রেণি", "ষষ্ঠ শ্রেণি", "সপ্তম শ্রেণি", "অষ্টম শ্রেণি", "নবম শ্রেণি", "দশম শ্রেণি"]
    : ["Play", "Nursery", "Class 1", "Class 2", "Class 3", "Class 4", "Class 5", "Class 6", "Class 7", "Class 8", "Class 9", "Class 10"];

  const groupMap = new Map(groups.map((g) => [g.id, nm(g)]));
  const subjectsByClass = new Map<string, typeof subjects>();
  for (const s of subjects) {
    const arr = subjectsByClass.get(s.class_id) ?? [];
    arr.push(s);
    subjectsByClass.set(s.class_id, arr);
  }
  const sectionsByClass = new Map<string, typeof sections>();
  for (const sec of sections) {
    const arr = sectionsByClass.get(sec.class_id) ?? [];
    arr.push(sec);
    sectionsByClass.set(sec.class_id, arr);
  }

  return (
    <>
      <ResultBand
        title={page?.title || (bn ? "একাডেমিক ও শিক্ষাক্রম" : "Academics & Curriculum")}
        en={bn ? "Academic Programs, Routines & Grading" : "প্লে থেকে দশম শ্রেণি · শিক্ষাব্যবস্থা ও রুটিন"}
        sub={
          bn
            ? "প্লে থেকে দশম শ্রেণি (SSC) পর্যন্ত পাঠ্যক্রম, বিভাগসমূহ, সাপ্তাহিক ক্লাস ও পরীক্ষার রুটিন এবং গ্রেডিং পদ্ধতি।"
            : "Curriculum from Play to Class 10 (SSC), streams, class & exam routines, grading policy and academic calendar."
        }
      />

      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12">
        {/* Academic Wings */}
        <section id="wings">
          <h2 className="mb-5 text-2xl font-extrabold text-[#111111] md:text-3xl">
            {bn ? "শিক্ষাস্তরসমূহ" : "Academic Wings"}
          </h2>
          <div className="grid gap-6 md:grid-cols-3">
            {WINGS[lang].map((w) => (
              <article key={w.id} id={w.id} className="rounded-2xl border border-[#D9B25A] bg-[linear-gradient(160deg,#FDF9EC_0%,#F6E9C3_100%)] p-7 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#111111] text-[#F2C230]">
                    <w.icon size={22} strokeWidth={1.6} aria-hidden />
                  </span>
                  <span className="rounded-full border border-[#D9B25A] bg-white px-3 py-1 text-xs font-bold text-[#6B4E0E]">{w.badge}</span>
                </div>
                <h3 className="mt-4 text-xl font-extrabold text-[#111111]">{w.title}</h3>
                <p className="mt-2 text-sm leading-7 text-[#4A4535] sm:text-base">{w.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Classes, Sections, Groups & Subjects */}
        <section className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Card>
            <div className="flex items-center gap-2.5">
              <Layers size={22} className="text-[#8A6410]" aria-hidden />
              <h2 className="text-2xl font-extrabold text-[#111111]">{bn ? "শ্রেণি ও বিষয় কাঠামো" : "Classes & Subjects"}</h2>
            </div>
            {classes.length > 0 ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {classes.map((c) => {
                  const clsSubs = subjectsByClass.get(c.id) ?? [];
                  const clsSecs = sectionsByClass.get(c.id) ?? [];
                  return (
                    <div key={c.id} className="rounded-xl border border-[#E8D49A] bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-base font-extrabold text-[#111111]">{nm(c)}</h3>
                        <span className="rounded-full bg-[#F6EAC8] px-2.5 py-0.5 text-[11px] font-bold text-[#6B4E0E]">
                          {EVAL_LABEL[lang][c.eval_type] ?? c.eval_type}
                        </span>
                      </div>
                      {clsSecs.length > 0 && (
                        <p className="mt-1 text-xs font-medium text-[#525C57]">
                          {bn ? "শাখা:" : "Sections:"} {clsSecs.map((sec) => nm(sec)).join(", ")}
                        </p>
                      )}
                      {clsSubs.length > 0 ? (
                        <ul className="mt-2.5 flex flex-wrap gap-1.5">
                          {clsSubs.map((s) => (
                            <li key={s.id} className="rounded-md border border-[#EFEAD9] bg-[#FDF9EC] px-2 py-0.5 text-xs font-semibold text-[#3B3320]">
                              {nm(s)}
                              {s.group_id && groupMap.has(s.group_id) ? ` (${groupMap.get(s.group_id)})` : ""}
                              {s.is_optional ? (bn ? " • ঐচ্ছিক" : " • Opt.") : ""}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-2 text-xs text-[#6B4E0E]/80">
                          {c.eval_type === "comment"
                            ? bn ? "মৌখিক ও হাতে-কলমে মূল্যায়ন" : "Activity & descriptive grading"
                            : bn ? "জাতীয় শিক্ষাক্রম অনুযায়ী নির্ধারিত বিষয়সমূহ" : "Standard national curriculum subjects"}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <ul className="mt-4 flex flex-wrap gap-2.5">
                {fallbackClasses.map((name) => (
                  <li key={name} className="rounded-full border border-[#D9B25A] bg-white px-4 py-2 text-sm font-bold text-[#3B3320]">{name}</li>
                ))}
              </ul>
            )}
          </Card>

          <div className="grid content-start gap-6">
            <Card>
              <h2 className="text-xl font-extrabold text-[#111111]">{d.groups}</h2>
              <p className="mt-1 text-sm text-[#525C57]">
                {bn ? "নবম ও দশম শ্রেণিতে শিক্ষার্থীরা তিনটি বিভাগের যেকোনো একটিতে পড়াশোনা করতে পারে:" : "Students in Class 9 and 10 choose from three streams:"}
              </p>
              <ul className="mt-4 grid gap-2.5">
                {(groups.length > 0
                  ? groups.map((g) => nm(g))
                  : bn
                    ? ["বিজ্ঞান (Science)", "মানবিক (Humanities)", "ব্যবসায় শিক্ষা (Business Studies)"]
                    : ["Science", "Humanities", "Business Studies"]
                ).map((name) => (
                  <li key={name} className="rounded-xl border border-[#E8D49A] bg-white px-4 py-2.5 text-sm font-bold text-[#111111]">
                    {name}
                  </li>
                ))}
              </ul>
            </Card>

            {/* Grading Scale */}
            <Card>
              <div className="flex items-center gap-2">
                <Scale size={20} className="text-[#8A6410]" aria-hidden />
                <h2 className="text-xl font-extrabold text-[#111111]">{bn ? "গ্রেডিং পদ্ধতি (GPA)" : "GPA Grading Scale"}</h2>
              </div>
              <table className="mt-3 w-full border-collapse overflow-hidden rounded-xl bg-white text-center text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#111111] text-[#F2C230]">
                    <th className="border border-[#D9B25A] px-2 py-2">{bn ? "নম্বর (%)" : "Marks (%)"}</th>
                    <th className="border border-[#D9B25A] px-2 py-2">{bn ? "গ্রেড" : "Grade"}</th>
                    <th className="border border-[#D9B25A] px-2 py-2">{bn ? "পয়েন্ট" : "GP"}</th>
                  </tr>
                </thead>
                <tbody>
                  {DEFAULT_GRADE_SCALE.map((g, i, a) => (
                    <tr key={g.grade} className={g.isFail ? "bg-[#FBEDED] text-danger font-bold" : i % 2 === 1 ? "bg-[#FDF9EC]" : ""}>
                      <td className="border border-[#E8D49A] px-2 py-1.5 font-semibold">
                        {i === 0
                          ? `${digits(g.minPercent, lang)}–${digits(100, lang)}`
                          : `${digits(g.minPercent, lang)}–${digits(a[i - 1].minPercent - 1, lang)}`}
                      </td>
                      <td className="border border-[#E8D49A] px-2 py-1.5 font-extrabold">{g.grade}</td>
                      <td className="border border-[#E8D49A] px-2 py-1.5 font-bold">{digits(g.gp.toFixed(2), lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2.5 text-xs leading-5 text-[#525C57]">
                {bn
                  ? "দ্রষ্টব্য: প্লে ও নার্সারি শ্রেণিতে মন্তব্যভিত্তিক মূল্যায়ন এবং ৪র্থ বিষয়ে GPA ২.০০-এর অতিরিক্ত পয়েন্ট যোগ হয়।"
                  : "Note: Play & Nursery use descriptive feedback; optional (4th) subject adds GP points above 2.00."}
              </p>
            </Card>
          </div>
        </section>

        {/* Class & Exam Routine Explorer */}
        <RoutineExplorer
          lang={lang}
          classes={classes.map((c) => ({ id: c.id, name: nm(c) }))}
          classRoutines={classRoutines}
          examRoutines={examRoutines}
        />

        {/* Academic Calendar & Holidays */}
        <Card>
          <div className="flex items-center gap-2.5">
            <CalendarDays size={22} className="text-[#8A6410]" aria-hidden />
            <h2 className="text-2xl font-extrabold text-[#111111]">{bn ? "শিক্ষাপঞ্জি ও ছুটির তালিকা" : "Academic Calendar & Holidays"}</h2>
          </div>
          {holidays.length > 0 ? (
            <ul className="mt-4 grid gap-2.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {holidays.map((h) => (
                <li key={h.on_date + h.title} className="rounded-xl border border-[#E8D49A] bg-white p-3.5 shadow-xs">
                  <p className="text-xs font-bold text-[#8A6410]">
                    {new Date(h.on_date).toLocaleDateString(bn ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric" })}
                  </p>
                  <p className="mt-0.5 font-bold text-[#111111]">{h.title}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm leading-7 text-[#525C57]">
              {bn
                ? "সরকারি ও বিদ্যালয়ের বার্ষিক ছুটির তালিকা যুক্ত হলে এখানে তারিখসহ প্রদর্শিত হবে। সর্বশেষ ছুটির ঘোষণার জন্য নোটিশ বোর্ড দেখুন।"
                : "Annual holidays and academic calendar dates will appear here once updated. Check the Notice Board for the latest circulars."}
            </p>
          )}
        </Card>

        {page?.body && (
          <Card>
            <div className="whitespace-pre-line text-[17px] leading-8 text-[#2B2A25]">{page.body}</div>
          </Card>
        )}

        {/* Quick Navigation CTA */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#111111] p-6 text-white md:p-8">
          <div>
            <h2 className="text-xl font-extrabold text-[#F2C230] md:text-2xl">
              {bn ? "ভর্তি অথবা পরীক্ষার ফলাফল দেখতে চান?" : "Looking for admissions or exam results?"}
            </h2>
            <p className="mt-1 text-sm text-white/80">
              {bn ? "অনলাইনে আবেদন জমা দিন অথবা রোল নম্বর দিয়ে ডিজিটাল মার্কশিট দেখুন।" : "Apply online or view official verified marksheets by roll number."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/admissions" className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-[#C8961E] px-5 text-sm font-bold text-[#111111] hover:bg-[#F2C230]">
              {d.admissions} <ArrowRight size={15} aria-hidden />
            </Link>
            <Link href="/results" className="inline-flex h-11 items-center rounded-lg border border-white/30 px-5 text-sm font-bold text-white hover:bg-white/10">
              {d.results}
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}

export default function AcademicsPage() {
  return (
    <PublicPage bare>
      <Suspense fallback={<div className="min-h-screen bg-paper" />}>
        <Body />
      </Suspense>
    </PublicPage>
  );
}
