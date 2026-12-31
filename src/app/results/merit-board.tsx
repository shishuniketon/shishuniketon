"use client";

import { Award, FileDown, Search, Trophy } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { MeritBoardData, MeritBoardRow } from "@/lib/results/public";

const bnNum = (n: number | string | null | undefined) =>
  n == null ? "—" : String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

const PART_LABEL: Record<string, string> = { mcq: "MCQ", cq: "CQ", practical: "ব্যব.", viva: "মৌ.", total: "মোট" };

function ordinalBn(pos: number | null, lang: Lang): string {
  if (pos == null) return "—";
  if (lang === "en") return `#${pos}`;
  if (pos === 1) return "১ম স্থান";
  if (pos === 2) return "২য় স্থান";
  if (pos === 3) return "৩য় স্থান";
  return `${bnNum(pos)}তম`;
}

export function MeritBoard({
  lang = "bn",
  board,
  exams,
  classes,
  requireVerification,
}: {
  lang?: Lang;
  board: MeritBoardData;
  exams: { id: string; name: string; classIds: string[] }[];
  classes: { id: string; name: string }[];
  requireVerification?: boolean;
}) {
  const isBn = lang === "bn";
  const router = useRouter();
  const [filterQ, setFilterQ] = useState("");
  const fmt = (v: number | string | null | undefined) => (isBn ? bnNum(v) : (v ?? "—"));

  const currentExam = exams.find((e) => e.id === board.selectedExamId);
  const availableClasses = currentExam ? classes.filter((c) => currentExam.classIds.includes(c.id)) : [];

  const toppers = board.rows.filter((r) => r.status === "pass" && r.meritPosition != null && r.meritPosition <= 3);
  const filteredRows = board.rows.filter((r) => {
    const q = filterQ.trim().toLowerCase();
    if (!q) return true;
    return [r.name, r.studentCode, String(r.roll), bnNum(r.roll), r.sectionName].some((x) => x.toLowerCase().includes(q));
  });

  function navigateBoard(nextExamId: string, nextClassId: string | null, nextSectionId: string | null = null) {
    const params = new URLSearchParams();
    if (nextExamId) params.set("exam", nextExamId);
    if (nextClassId) params.set("class", nextClassId);
    if (nextSectionId) params.set("section", nextSectionId);
    router.push(`/results?${params.toString()}#merit-board`);
  }

  return (
    <section id="merit-board" className="mx-auto max-w-7xl px-4 pb-16">
      <div className="rounded-2xl border-2 border-[#C8961E] bg-white p-5 shadow-sm md:p-7">
        {/* Header + Controls */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E8D49A] pb-5">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-3 py-1 text-xs font-bold text-[#F2C230]">
              <Trophy size={13} /> {isBn ? "প্রকাশিত মেধাতালিকা ও নম্বর বিবরণী" : "Published Class Merit Board"}
            </p>
            <h2 className="mt-2 text-2xl font-extrabold text-[#111111]">
              {board.selectedExamName}
              {board.selectedClassName ? ` · ${board.selectedClassName}` : ""}
              {board.selectedSectionName ? ` (শাখা ${board.selectedSectionName})` : ""}
            </h2>
            <p className="mt-1 text-xs font-medium text-[#6B4E0E]">
              {isBn
                ? "ভর্তি থেকেই শিক্ষার্থীর নাম, আইডি এবং সারা বছরের রোল নম্বর একই থাকে। নিচের ১ম, ২য়, ৩য় হলো এই পরীক্ষার ফলাফল অনুযায়ী মেধাক্রম।"
                : "Student ID, Name, and yearly Class Roll stay fixed all year; 1st, 2nd, 3rd show exam merit rankings."}
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <label className="text-xs font-bold text-[#4A4535]">
              {isBn ? "পরীক্ষা" : "Exam"}
              <select
                value={board.selectedExamId ?? ""}
                onChange={(e) => {
                  const nextEx = exams.find((x) => x.id === e.target.value);
                  const nextCls =
                    nextEx && board.selectedClassId && (nextEx.classIds.length === 0 || nextEx.classIds.includes(board.selectedClassId))
                      ? board.selectedClassId
                      : null;
                  navigateBoard(e.target.value, nextCls, null);
                }}
                className="mt-1 block h-10 rounded-lg border border-[#D9C58F] bg-[#FDF9EC] px-3 text-sm font-bold text-[#111111]"
              >
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-bold text-[#4A4535]">
              {isBn ? "শ্রেণি" : "Class"}
              <select
                value={board.selectedClassId ?? ""}
                onChange={(e) => navigateBoard(board.selectedExamId ?? "", e.target.value || null, null)}
                className="mt-1 block h-10 rounded-lg border border-[#D9C58F] bg-[#FDF9EC] px-3 text-sm font-bold text-[#111111]"
              >
                <option value="">{isBn ? "— আগে শ্রেণি বেছে নিন —" : "— Select Class First —"}</option>
                {availableClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            {board.selectedClassId && board.availableSections.length > 0 && (
              <label className="text-xs font-bold text-[#4A4535]">
                {isBn ? "শাখা" : "Section"}
                <select
                  value={board.selectedSectionId ?? ""}
                  onChange={(e) => navigateBoard(board.selectedExamId ?? "", board.selectedClassId, e.target.value || null)}
                  className="mt-1 block h-10 rounded-lg border border-[#D9C58F] bg-[#FDF9EC] px-3 text-sm font-bold text-[#111111]"
                >
                  <option value="">{isBn ? "সকল শাখা" : "All Sections"}</option>
                  {board.availableSections.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      {isBn ? `শাখা ${sec.name}` : `Section ${sec.name}`}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {board.selectedClassId && (
              <label className="text-xs font-bold text-[#4A4535]">
                {isBn ? "তালিকায় খুঁজুন" : "Filter"}
                <span className="relative mt-1 block">
                  <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8A6410]" aria-hidden />
                  <input
                    type="search"
                    value={filterQ}
                    onChange={(e) => setFilterQ(e.target.value)}
                    placeholder={isBn ? "নাম, রোল বা আইডি…" : "Name, roll or ID…"}
                    className="h-10 rounded-lg border border-[#D9C58F] bg-white pl-8 pr-3 text-sm"
                  />
                </span>
              </label>
            )}
          </div>
        </div>

        {/* Prompt to choose Class first before showing section/merit results */}
        {!board.selectedClassId ? (
          <div className="mt-6 rounded-xl border border-[#E8D49A] bg-[#FDF9EC] p-6 text-center">
            <p className="text-base font-extrabold text-[#111111]">
              {isBn ? "প্রকাশিত ফলাফল ও মেধাতালিকা দেখতে আগে উপরের \"শ্রেণি\" সিলেক্ট করুন" : "Select a Class above to view published results and merit rankings"}
            </p>
            <p className="mt-1 text-xs text-[#6B4E0E]">
              {isBn ? "শ্রেণি নির্বাচন করার পর ওই শ্রেণিতে শাখা থাকলে শাখা বেছে নিতে পারবেন, আর না থাকলে সরাসরি পূর্ণ মেধাতালিকা দেখাবে।" : "Once a Class is chosen, any active sections for that Class will appear automatically."}
            </p>
          </div>
        ) : (
        <>

        {/* Top 3 Merit Spotlight Podium Cards */}
        {toppers.length > 0 && (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {toppers.slice(0, 3).map((t) => {
              const first = t.meritPosition === 1;
              return (
                <div
                  key={t.resultId}
                  className={`relative rounded-2xl border-2 p-4 shadow-sm ${
                    first ? "border-[#C8961E] bg-[linear-gradient(155deg,#111111_0%,#262115_100%)] text-white" : "border-[#D9B25A] bg-[#FDF9EC] text-[#111111]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold ${
                        first ? "bg-[#F2C230] text-[#111111]" : "bg-[#111111] text-[#F2C230]"
                      }`}
                    >
                      <Award size={13} /> {ordinalBn(t.meritPosition, lang)}
                    </span>
                    <span className={`rounded px-2 py-0.5 text-xs font-bold ${first ? "bg-white/15 text-[#F2C230]" : "bg-white text-[#6B4E0E]"}`}>
                      {isBn ? `রোল ${fmt(t.roll)}` : `Roll ${t.roll}`}
                    </span>
                  </div>

                  <p className={`mt-2.5 text-lg font-extrabold ${first ? "text-[#F2C230]" : "text-[#111111]"}`}>{t.name}</p>
                  <p className={`text-xs ${first ? "text-white/80" : "text-[#4A4535]"}`}>
                    {isBn
                      ? `আইডি: ${t.studentCode}${board.availableSections.length > 0 && t.sectionName ? ` · শাখা ${t.sectionName}` : ""}`
                      : `ID: ${t.studentCode}${board.availableSections.length > 0 && t.sectionName ? ` · Sec ${t.sectionName}` : ""}`}
                  </p>

                  <div className={`mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs ${first ? "border-white/15" : "border-[#E8D49A]"}`}>
                    <span>
                      {isBn ? "মোট:" : "Total:"} <b>{fmt(t.totalMarks)}{t.fullMarks != null ? ` / ${fmt(t.fullMarks)}` : ""}</b> ·{" "}
                      {isBn ? "জিপিএ:" : "GPA:"} <b>{t.gpa != null ? fmt(t.gpa.toFixed(2)) : "—"}{t.grade ? ` (${t.grade})` : ""}</b>
                    </span>
                    {t.token && !requireVerification && (
                      <Link
                        href={`/results/${t.examId}/${t.token}`}
                        className={`inline-flex items-center gap-1 font-extrabold underline ${first ? "text-[#F2C230]" : "text-[#6B4E0E]"}`}
                      >
                        <FileDown size={13} /> {isBn ? "মার্কশিট PDF" : "PDF"}
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Complete Ranked Merit Table with Subject-Wise Marks */}
        {filteredRows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">
            {isBn ? "এই শ্রেণি বা অনুসন্ধানে কোনো প্রকাশিত ফলাফল পাওয়া যায়নি।" : "No published results matched this selection."}
          </p>
        ) : (
          <div className="mt-6 overflow-x-auto rounded-xl border border-[#E8D49A]">
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#111111] text-[#F2C230]">
                  <th className="border border-[#6B4E0E] px-2.5 py-2 text-center">{isBn ? "মেধাক্রম" : "Rank"}</th>
                  <th className="border border-[#6B4E0E] px-2.5 py-2 text-center">{isBn ? "মূল রোল" : "Roll"}</th>
                  <th className="border border-[#6B4E0E] px-2.5 py-2 text-left">{isBn ? "আইডি" : "ID"}</th>
                  <th className="min-w-[150px] border border-[#6B4E0E] px-2.5 py-2 text-left">{isBn ? "শিক্ষার্থীর নাম" : "Student Name"}</th>
                  {board.subjects.map((sub) => (
                    <th key={sub.id} className="border border-[#6B4E0E] px-2 py-2 text-center">
                      {sub.name}
                    </th>
                  ))}
                  <th className="border border-[#6B4E0E] px-2.5 py-2 text-center">{isBn ? "মোট" : "Total"}</th>
                  <th className="border border-[#6B4E0E] px-2.5 py-2 text-center">{isBn ? "জিপিএ" : "GPA"}</th>
                  <th className="border border-[#6B4E0E] px-2.5 py-2 text-center">{isBn ? "অবস্থা" : "Status"}</th>
                  {!requireVerification && <th className="border border-[#6B4E0E] px-2.5 py-2 text-center">{isBn ? "মার্কশিট" : "PDF"}</th>}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r: MeritBoardRow, idx: number) => {
                  const held = r.status === "withheld";
                  const failed = r.status === "fail" || r.status === "incomplete";
                  return (
                    <tr key={r.resultId} className={idx % 2 ? "bg-[#FDF9EC]" : "bg-white"}>
                      <td className="border border-[#E8D49A] px-2 py-2 text-center font-extrabold">
                        {r.meritPosition != null ? (
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs ${
                              r.meritPosition <= 3 ? "bg-[#111111] text-[#F2C230]" : "bg-[#FBE9B0] text-[#6B4E0E]"
                            }`}
                          >
                            {ordinalBn(r.meritPosition, lang)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="border border-[#E8D49A] px-2 py-2 text-center font-bold">{fmt(r.roll)}</td>
                      <td className="border border-[#E8D49A] px-2 py-2 font-mono text-xs text-[#4A4535]">{r.studentCode}</td>
                      <td className="border border-[#E8D49A] px-2.5 py-2">
                        <span className="font-bold text-[#111111]">{r.name}</span>
                        {board.availableSections.length > 0 && (
                          <span className="block text-[11px] text-muted">{isBn ? `শাখা: ${r.sectionName}` : `Sec: ${r.sectionName}`}</span>
                        )}
                      </td>
                      {board.subjects.map((sub) => {
                        const sc = r.scores[sub.id];
                        const splitParts = sc?.parts?.filter((p) => p.kind !== "total" || (sc.parts?.length ?? 0) > 1) ?? [];
                        return (
                          <td key={sub.id} className={`border border-[#E8D49A] px-2 py-2 text-center font-semibold ${sc?.passed === false ? "text-danger" : ""}`}>
                            {held || !sc ? (
                              "—"
                            ) : sc.absent && !sc.total ? (
                              isBn ? "অনু." : "AB"
                            ) : (
                              <>
                                <span>
                                  <b>{fmt(sc.total)}</b>
                                  {sc.fullMarks != null && <span className="text-[10px] font-normal text-muted">/{fmt(sc.fullMarks)}</span>}
                                </span>
                                {splitParts.length > 0 && (
                                  <span className="mt-0.5 block text-[10px] font-normal text-[#6B4E0E]">
                                    {splitParts.map((p) => `${PART_LABEL[p.kind] ?? p.kind} ${p.absent ? (isBn ? "অনু." : "AB") : fmt(p.marks)}`).join(" + ")}
                                  </span>
                                )}
                                {(sc.grade || sc.gp != null) && (
                                  <span className={`mt-0.5 block text-[10px] font-bold ${sc.passed === false ? "text-danger" : "text-[#137333]"}`}>
                                    {sc.grade ?? ""}{sc.gp != null ? ` (${isBn ? `GP ${fmt(sc.gp.toFixed(2))}` : `GP ${sc.gp.toFixed(2)}`})` : ""}
                                  </span>
                                )}
                              </>
                            )}
                          </td>
                        );
                      })}
                      <td className="border border-[#E8D49A] px-2 py-2 text-center font-extrabold">
                        {held ? "—" : (
                          <>
                            {fmt(r.totalMarks)}
                            {r.fullMarks != null && <span className="block text-[10px] font-normal text-muted">/ {fmt(r.fullMarks)}</span>}
                          </>
                        )}
                      </td>
                      <td className="border border-[#E8D49A] px-2 py-2 text-center font-bold">
                        {held || r.gpa == null ? "—" : fmt(r.gpa.toFixed(2))}
                        {r.grade ? <span className="ml-1 text-xs text-[#6B4E0E]">({r.grade})</span> : null}
                      </td>
                      <td className={`border border-[#E8D49A] px-2 py-2 text-center text-xs font-extrabold ${failed || held ? "text-danger" : "text-[#137333]"}`}>
                        {r.status === "pass"
                          ? isBn ? "উত্তীর্ণ" : "Pass"
                          : r.status === "fail"
                            ? isBn ? "অনুত্তীর্ণ" : "Fail"
                            : r.status === "incomplete"
                              ? isBn ? "অসম্পূর্ণ" : "Incomplete"
                              : isBn ? "স্থগিত" : "Held"}
                      </td>
                      {!requireVerification && (
                        <td className="border border-[#E8D49A] px-2 py-2 text-center">
                          {r.token ? (
                            <Link
                              href={`/results/${r.examId}/${r.token}`}
                              className="inline-flex items-center gap-1 rounded bg-[#111111] px-2.5 py-1 text-[11px] font-bold text-[#F2C230] hover:bg-[#2A2A25]"
                            >
                              <FileDown size={12} /> PDF
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        </>
        )}
      </div>
    </section>
  );
}
