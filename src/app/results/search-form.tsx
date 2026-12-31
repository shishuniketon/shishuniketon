"use client";

import { FileDown, Search, Trophy } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { searchResult, type SearchState } from "./actions";

interface Props {
  lang?: Lang;
  sessions: { id: string; name: string; current: boolean }[];
  classes: { id: string; name: string }[];
  sections?: { id: string; classId: string; name: string }[];
  exams: { id: string; name: string; type: string; sessionId: string; classIds: string[]; sectionsByClass?: Record<string, string[]> }[];
  standardTypes?: { type: string; bn: string }[];
  requireCode?: boolean;
}

const bnDigits = (n: number | string) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
const rankLabel = (pos: number, bn: boolean) => {
  if (!bn) return `#${pos}`;
  if (pos === 1) return "১ম স্থান";
  if (pos === 2) return "২য় স্থান";
  if (pos === 3) return "৩য় স্থান";
  return `${bnDigits(pos)}তম`;
};

const num = (n: number, lang: Lang) => (
  <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#111111] text-xs font-bold text-[#F2C230]">
    {lang === "bn" ? "০১২৩৪৫৬৭৮৯"[n] : n}
  </span>
);

/**
 * Result search form supporting published exam quick-picks, search by Roll / Student ID / Name, and bilingual UI.
 */
export function SearchForm({ lang = "bn", sessions, classes, sections = [], exams, requireCode }: Props) {
  const bn = lang === "bn";
  const [state, action, pending] = useActionState<SearchState, FormData>(searchResult, {});
  const [sessionId, setSessionId] = useState((sessions.find((s) => s.current) ?? sessions[0])?.id ?? "");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [selectedExam, setSelectedExam] = useState("");

  // Show ONLY classes that actually have published exam results in the chosen session
  const sessionExams = exams.filter((e) => !sessionId || e.sessionId === sessionId);
  const sessionClassIds = new Set(sessionExams.flatMap((e) => e.classIds));
  const availableClasses = classes.filter((c) => sessionClassIds.has(c.id));
  const effectiveClassId = availableClasses.some((c) => c.id === classId) ? classId : "";

  // Show ONLY sections that actually have published exam results for the chosen class & session
  const publishedSecIds = new Set(
    effectiveClassId
      ? sessionExams.filter((e) => e.classIds.includes(effectiveClassId)).flatMap((e) => e.sectionsByClass?.[effectiveClassId] ?? [])
      : [],
  );
  const classSections = effectiveClassId
    ? sections.filter((s) => s.classId === effectiveClassId && (!sessionExams.some((e) => e.sectionsByClass) || publishedSecIds.has(s.id)))
    : [];
  const showSection = Boolean(effectiveClassId && classSections.length > 0);
  const effectiveSectionId = showSection && classSections.some((s) => s.id === sectionId) ? sectionId : "";

  const matchingExams = sessionExams.filter(
    (e) =>
      (!effectiveClassId || e.classIds.includes(effectiveClassId)) &&
      (!effectiveSectionId || (e.sectionsByClass?.[effectiveClassId]?.includes(effectiveSectionId) ?? true)),
  );
  const validOptions = matchingExams.map((e) => `exam:${e.id}`);
  const examValue = validOptions.includes(selectedExam) ? selectedExam : (validOptions.length === 1 ? validOptions[0] : "");

  const field = "mt-1.5 block h-12 w-full rounded-xl border border-[#D9C58F] bg-[#FDF9EC] px-3 text-base font-medium text-[#111111] focus:border-[#C8961E] focus:outline-none focus:ring-[3px] focus:ring-[#C8961E]/20";
  const label = "text-sm font-bold text-[#111111]";
  const canSearch = sessions.length > 0 && exams.length > 0 && classes.length > 0;

  return (
    <div className="grid gap-5">
      {!canSearch ? (
        <p className="rounded-xl border border-[#E8D49A] bg-[#FDF9EC] p-4 text-sm text-[#4A4535]">
          {bn
            ? "এখনো কোনো শ্রেণি বা শাখার ফলাফল প্রকাশিত হয়নি। অ্যাডমিন, সুপার অ্যাডমিন বা শিক্ষক ফলাফল প্রকাশ করলে এখানে শুধু সেই শ্রেণি ও শাখাগুলো দেখাবে।"
            : "No published results yet. Once an admin or teacher publishes results, only those classes and sections will appear here."}
        </p>
      ) : (
        <form action={action} className="grid gap-5">
          <input type="hidden" name="lang" value={lang} />
          <label className={label}>
            {num(1, lang)}{bn ? "সাল" : "Year"}{" "}
            {bn && <span lang="en" className="font-medium text-[#6B4E0E]">Year</span>}
            <select
              name="sessionId"
              className={field}
              value={sessionId}
              onChange={(e) => {
                setSessionId(e.target.value);
                setClassId("");
                setSectionId("");
              }}
              required
            >
              {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className={label}>
            {num(2, lang)}{bn ? "শ্রেণি" : "Class"}{" "}
            {bn && <span lang="en" className="font-medium text-[#6B4E0E]">Class</span>}
            <select
              name="classId"
              className={field}
              value={effectiveClassId}
              onChange={(e) => {
                setClassId(e.target.value);
                setSectionId("");
              }}
              required
            >
              <option value="">{bn ? "— আগে শ্রেণি নির্বাচন করুন —" : "— Select Class First —"}</option>
              {availableClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          {showSection && (
            <label className={label}>
              {num(3, lang)}{bn ? "শাখা" : "Section"}{" "}
              {bn && <span lang="en" className="font-medium text-[#6B4E0E]">Section</span>}
              <select name="sectionId" className={field} value={effectiveSectionId} onChange={(e) => setSectionId(e.target.value)}>
                <option value="">{bn ? "সকল শাখা" : "All Sections"}</option>
                {classSections.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {bn ? `শাখা ${sec.name}` : `Section ${sec.name}`}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={label}>
            {num(showSection ? 4 : 3, lang)}{bn ? "পরীক্ষা" : "Exam"}{" "}
            {bn && <span lang="en" className="font-medium text-[#6B4E0E]">Exam</span>}
            <select name="exam" className={field} value={examValue} onChange={(e) => setSelectedExam(e.target.value)} required>
              <option value="">{bn ? "— পরীক্ষা নির্বাচন করুন —" : "— Select Exam —"}</option>
              {matchingExams.map((e) => <option key={e.id} value={`exam:${e.id}`}>{e.name}</option>)}
            </select>
          </label>
          <label className={label}>
            {num(showSection ? 5 : 4, lang)}{bn ? "রোল নম্বর, আইডি অথবা নাম" : "Roll Number, Student ID, or Name"}{" "}
            <input
              name="query"
              required
              autoComplete="off"
              placeholder={bn ? "যেমন: ১২ বা 20260001 বা রাফি" : "e.g. 12 or 20260001 or Rafi"}
              className={field}
            />
          </label>
          {requireCode && (
            <label className={label}>
              {num(showSection ? 6 : 5, lang)}{bn ? "শিক্ষার্থী আইডি" : "Student ID"}{" "}
              {bn && <span lang="en" className="font-medium text-[#6B4E0E]">Student ID</span>}
              <input name="studentCode" required autoComplete="off" placeholder={bn ? "যেমন 20260001" : "e.g. 20260001"} className={field} />
            </label>
          )}
          {state.error && (
            <p role="alert" className="rounded-xl border border-danger bg-[#FBEDED] p-3.5 text-sm font-semibold text-danger">
              {state.error}
            </p>
          )}
          <button disabled={pending} className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[#111111] px-6 text-base font-bold text-[#F2C230] shadow-sm transition-colors hover:bg-[#2B2A25] disabled:opacity-60">
            <Search size={17} aria-hidden />
            {pending ? (bn ? "খোঁজা হচ্ছে…" : "Searching…") : (bn ? "ফলাফল দেখুন" : "View Result")}
          </button>
        </form>
      )}

      {state.matches && state.matches.length > 0 && (
        <div className="rounded-xl border-2 border-[#C8961E] bg-[#FDF9EC] p-4">
          <p className="text-sm font-extrabold text-[#111111]">
            {bn ? `${bnDigits(state.matches.length)} জন শিক্ষার্থী পাওয়া গেছে:` : `${state.matches.length} matching students:`}
          </p>
          <ul className="mt-2.5 grid gap-2">
            {state.matches.map((m) => (
              <li key={`${m.examId}-${m.token}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E8D49A] bg-white p-3 text-sm">
                <div>
                  <p className="font-extrabold text-[#111111]">
                    {m.name}
                    {m.classPosition != null && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-[#111111] px-2.5 py-0.5 text-[11px] font-bold text-[#F2C230]">
                        <Trophy size={11} /> {rankLabel(m.classPosition, bn)}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-[#4A4535]">
                    {bn
                      ? `রোল: ${bnDigits(m.roll)} · আইডি: ${m.studentCode}${m.sectionName ? ` · শাখা ${m.sectionName}` : ""}`
                      : `Roll: ${m.roll} · ID: ${m.studentCode}${m.sectionName ? ` · Sec ${m.sectionName}` : ""}`}
                    {m.totalMarks != null &&
                      (bn
                        ? ` · মোট নম্বর: ${bnDigits(m.totalMarks)}${m.fullMarks != null ? ` / ${bnDigits(m.fullMarks)}` : ""}`
                        : ` · Total: ${m.totalMarks}${m.fullMarks != null ? ` / ${m.fullMarks}` : ""}`)}
                    {m.gpa != null && ` · GPA ${bn ? bnDigits(m.gpa.toFixed(2)) : m.gpa.toFixed(2)}${m.grade ? ` (${m.grade})` : ""}`}
                  </p>
                </div>
                <Link
                  href={`/results/${m.examId}/${m.token}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#C8961E] px-3.5 text-xs font-bold text-[#111111] hover:bg-[#F2C230]"
                >
                  <FileDown size={14} /> {bn ? "মার্কশিট PDF →" : "Marksheet PDF →"}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
