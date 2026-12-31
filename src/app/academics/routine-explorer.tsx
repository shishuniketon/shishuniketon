"use client";

import { Calendar, Clock, GraduationCap, User } from "lucide-react";
import { useState } from "react";
import type { Lang } from "@/lib/i18n";

export interface PublicClassRoutine {
  id: string;
  classId: string;
  className: string;
  sectionName: string | null;
  dayKey: string | null;
  dayLabel: string;
  startTime: string;
  endTime: string;
  subjectName: string;
  teacherName: string | null;
}

export interface PublicExamRoutine {
  id: string;
  classId: string;
  className: string;
  examDate: string | null;
  startTime: string;
  endTime: string;
  subjectName: string;
}

export function RoutineExplorer({
  lang,
  classes,
  classRoutines,
  examRoutines,
}: {
  lang: Lang;
  classes: { id: string; name: string }[];
  classRoutines: PublicClassRoutine[];
  examRoutines: PublicExamRoutine[];
}) {
  const [tab, setTab] = useState<"class" | "exam">("class");
  const [selectedClass, setSelectedClass] = useState<string>("all");

  const filteredClass = selectedClass === "all" ? classRoutines : classRoutines.filter((r) => r.classId === selectedClass);
  const filteredExam = selectedClass === "all" ? examRoutines : examRoutines.filter((r) => r.classId === selectedClass);

  const bn = lang === "bn";

  return (
    <section className="rounded-2xl border border-[#D9B25A] bg-[#FDF9EC] p-6 shadow-sm md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E8D49A] pb-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#111111]">
            {bn ? "ক্লাস ও পরীক্ষার রুটিন" : "Class & Exam Schedules"}
          </h2>
          <p className="mt-1 text-sm text-[#525C57]">
            {bn ? "শ্রেণি অনুযায়ী সাপ্তাহিক ক্লাস বা পরীক্ষার রুটিন ফিল্টার করে দেখুন।" : "Filter weekly class timings or upcoming exam schedules by class."}
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-[#D9B25A] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab("class")}
            className={`rounded-lg px-4 py-2 text-sm font-bold transition-colors ${tab === "class" ? "bg-[#111111] text-[#F2C230]" : "text-[#4A4535] hover:bg-[#FDF9EC]"}`}
          >
            {bn ? `ক্লাস রুটিন (${classRoutines.length})` : `Class Routine (${classRoutines.length})`}
          </button>
          <button
            type="button"
            onClick={() => setTab("exam")}
            className={`rounded-lg px-4 py-2 text-sm font-bold transition-colors ${tab === "exam" ? "bg-[#111111] text-[#F2C230]" : "text-[#4A4535] hover:bg-[#FDF9EC]"}`}
          >
            {bn ? `পরীক্ষার রুটিন (${examRoutines.length})` : `Exam Routine (${examRoutines.length})`}
          </button>
        </div>
      </div>

      {classes.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-bold text-[#6B4E0E]">{bn ? "শ্রেণি:" : "Class:"}</span>
          <button
            type="button"
            onClick={() => setSelectedClass("all")}
            className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${selectedClass === "all" ? "border-[#111111] bg-[#111111] text-[#F2C230]" : "border-[#D9B25A] bg-white text-[#3B3320] hover:bg-[#F6EAC8]"}`}
          >
            {bn ? "সকল শ্রেণি" : "All Classes"}
          </button>
          {classes.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedClass(c.id)}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${selectedClass === c.id ? "border-[#111111] bg-[#111111] text-[#F2C230]" : "border-[#D9B25A] bg-white text-[#3B3320] hover:bg-[#F6EAC8]"}`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {tab === "class" ? (
        filteredClass.length === 0 ? (
          <p className="mt-6 rounded-xl border border-[#E8D49A] bg-white p-6 text-center text-sm font-medium text-[#525C57]">
            {classRoutines.length === 0
              ? bn
                ? "ক্লাস রুটিন এখনো ওয়েবসাইটে প্রকাশিত হয়নি। অফিস বা শ্রেণি শিক্ষকের নিকট থেকে রুটিন সংগ্রহ করুন অথবা নোটিশ বোর্ড দেখুন।"
                : "Class routines have not been published online yet. Please check back later or visit the Notice Board."
              : bn
                ? "এই শ্রেণির জন্য এখনো কোনো রুটিন যুক্ত করা হয়নি।"
                : "No class routine published for the selected class."}
          </p>
        ) : (
          <>
            <div className="mt-5 hidden overflow-x-auto md:block">
              <table className="w-full border-collapse overflow-hidden rounded-xl bg-white text-sm">
                <thead>
                  <tr className="bg-[#F2DA94] text-[#111111]">
                    <th className="border border-[#D9B25A] px-3 py-2.5 text-left font-extrabold">{bn ? "শ্রেণি" : "Class"}</th>
                    <th className="border border-[#D9B25A] px-3 py-2.5 text-left font-extrabold">{bn ? "বার" : "Day"}</th>
                    <th className="border border-[#D9B25A] px-3 py-2.5 text-left font-extrabold">{bn ? "সময়" : "Time"}</th>
                    <th className="border border-[#D9B25A] px-3 py-2.5 text-left font-extrabold">{bn ? "বিষয়" : "Subject"}</th>
                    <th className="border border-[#D9B25A] px-3 py-2.5 text-left font-extrabold">{bn ? "শিক্ষক" : "Teacher"}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClass.map((r, i) => (
                    <tr key={r.id} className={i % 2 === 1 ? "bg-[#FDF9EC]/60" : ""}>
                      <td className="border border-[#E8D49A] px-3 py-2.5 font-bold">{r.className}{r.sectionName ? ` (${r.sectionName})` : ""}</td>
                      <td className="border border-[#E8D49A] px-3 py-2.5">{r.dayLabel}</td>
                      <td className="border border-[#E8D49A] px-3 py-2.5 tabular-nums">{r.startTime} – {r.endTime}</td>
                      <td className="border border-[#E8D49A] px-3 py-2.5 font-semibold">{r.subjectName}</td>
                      <td className="border border-[#E8D49A] px-3 py-2.5">{r.teacherName ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-5 grid gap-3 md:hidden">
              {filteredClass.map((r) => (
                <li key={r.id} className="rounded-xl border border-[#E8D49A] bg-white p-4 text-sm shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#111111]">{r.subjectName}</span>
                    <span className="rounded-full bg-[#F6EAC8] px-2.5 py-0.5 text-xs font-bold text-[#6B4E0E]">{r.className}{r.sectionName ? ` (${r.sectionName})` : ""}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#525C57]">
                    <span className="inline-flex items-center gap-1"><Calendar size={12} aria-hidden />{r.dayLabel}</span>
                    <span className="inline-flex items-center gap-1"><Clock size={12} aria-hidden />{r.startTime} – {r.endTime}</span>
                    {r.teacherName && <span className="inline-flex items-center gap-1"><User size={12} aria-hidden />{r.teacherName}</span>}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )
      ) : filteredExam.length === 0 ? (
        <p className="mt-6 rounded-xl border border-[#E8D49A] bg-white p-6 text-center text-sm font-medium text-[#525C57]">
          {examRoutines.length === 0
            ? bn
              ? "আসন্ন পরীক্ষার রুটিন প্রকাশিত হলে এখানে তারিখ ও সময়সহ দেখা যাবে।"
              : "Upcoming exam schedules will appear here once published."
            : bn
              ? "এই শ্রেণির পরীক্ষার রুটিন এখনো যুক্ত হয়নি।"
              : "No exam routine published for the selected class."}
        </p>
      ) : (
        <>
          <div className="mt-5 hidden overflow-x-auto md:block">
            <table className="w-full border-collapse overflow-hidden rounded-xl bg-white text-sm">
              <thead>
                <tr className="bg-[#F2DA94] text-[#111111]">
                  <th className="border border-[#D9B25A] px-3 py-2.5 text-left font-extrabold">{bn ? "তারিখ" : "Date"}</th>
                  <th className="border border-[#D9B25A] px-3 py-2.5 text-left font-extrabold">{bn ? "শ্রেণি" : "Class"}</th>
                  <th className="border border-[#D9B25A] px-3 py-2.5 text-left font-extrabold">{bn ? "সময়" : "Time"}</th>
                  <th className="border border-[#D9B25A] px-3 py-2.5 text-left font-extrabold">{bn ? "বিষয়" : "Subject"}</th>
                </tr>
              </thead>
              <tbody>
                {filteredExam.map((r, i) => (
                  <tr key={r.id} className={i % 2 === 1 ? "bg-[#FDF9EC]/60" : ""}>
                    <td className="border border-[#E8D49A] px-3 py-2.5 font-bold">{r.examDate ?? "—"}</td>
                    <td className="border border-[#E8D49A] px-3 py-2.5">{r.className}</td>
                    <td className="border border-[#E8D49A] px-3 py-2.5 tabular-nums">{r.startTime} – {r.endTime}</td>
                    <td className="border border-[#E8D49A] px-3 py-2.5 font-semibold">{r.subjectName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-5 grid gap-3 md:hidden">
            {filteredExam.map((r) => (
              <li key={r.id} className="rounded-xl border border-[#E8D49A] bg-white p-4 text-sm shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#111111]">{r.subjectName}</span>
                  <span className="rounded-full bg-[#F6EAC8] px-2.5 py-0.5 text-xs font-bold text-[#6B4E0E]">{r.className}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-4 text-xs text-[#525C57]">
                  <span className="inline-flex items-center gap-1"><GraduationCap size={12} aria-hidden />{r.examDate ?? "—"}</span>
                  <span className="inline-flex items-center gap-1"><Clock size={12} aria-hidden />{r.startTime} – {r.endTime}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
