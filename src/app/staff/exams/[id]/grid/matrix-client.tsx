"use client";

import { CheckCircle2, Lock, Search, Send } from "lucide-react";
import { useState } from "react";
import { saveMatrixAction } from "@/app/staff/super-actions";
import type { MatrixEntryInput } from "@/lib/services/marks";

interface Sub {
  subjectId: string;
  subjectName: string;
  groupId: string | null;
  submissionStatus: "pending" | "draft" | "submitted" | "approved";
  components: { componentId: string; kind: string; full: number }[];
}

interface Stu {
  enrollmentId: string;
  roll: number;
  studentCode: string;
  name: string;
  groupId: string | null;
}

interface Existing {
  enrollmentId: string;
  subjectId: string;
  componentId: string;
  marks: number | null;
  status: string;
}

const bn = (n: number | string) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
const KIND_BN: Record<string, string> = { mcq: "MCQ", cq: "CQ", practical: "ব্যব.", viva: "মৌ.", total: "নম্বর" };
const SUB_STATUS: Record<string, string> = { pending: "বাকি", draft: "খসড়া", submitted: "জমা", approved: "অনুমোদিত" };
const ABSENT_INPUTS = new Set(["a", "ab", "absent", "অনু", "অনু.", "অনুপস্থিত"]);

export function MarksMatrixClient({
  examId,
  sectionId,
  allowDecimal,
  canEditExam,
  isAdmin,
  subjects,
  students,
  initialMarks,
}: {
  examId: string;
  sectionId: string;
  allowDecimal: boolean;
  canEditExam: boolean;
  isAdmin: boolean;
  subjects: Sub[];
  students: Stu[];
  initialMarks: Existing[];
}) {
  const [vals, setVals] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const e of initialMarks) {
      const k = `${e.enrollmentId}|${e.subjectId}|${e.componentId}`;
      if (e.status === "absent") out[k] = "A";
      else if (e.status === "value" && e.marks != null) out[k] = String(e.marks);
    }
    return out;
  });
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);

  const visibleStudents = students.filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [s.name, s.studentCode, String(s.roll), bn(s.roll)].some((x) => x.toLowerCase().includes(q));
  });

  function isSubjectLocked(sub: Sub): boolean {
    if (!isAdmin && !canEditExam) return true;
    if (!isAdmin && (sub.submissionStatus === "submitted" || sub.submissionStatus === "approved")) return true;
    return false;
  }

  function parseCell(rawValue: string): { kind: "clear" | "absent" | "value" | "bad"; num?: number } {
    const t = rawValue.trim();
    if (!t) return { kind: "clear" };
    if (ABSENT_INPUTS.has(t.toLowerCase())) return { kind: "absent" };
    const latin = t.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/,/g, ".");
    const n = Number(latin);
    if (!Number.isFinite(n)) return { kind: "bad" };
    return { kind: "value", num: n };
  }

  async function submitAll(andSubmit: boolean) {
    setBusy(true);
    setMsg(null);
    const items: MatrixEntryInput[] = [];
    for (const sub of subjects) {
      if (isSubjectLocked(sub)) continue;
      for (const s of students) {
        if (sub.groupId && sub.groupId !== s.groupId) continue;
        for (const c of sub.components) {
          const k = `${s.enrollmentId}|${sub.subjectId}|${c.componentId}`;
          const parsed = parseCell(vals[k] ?? "");
          if (parsed.kind === "clear") {
            items.push({ subjectId: sub.subjectId, enrollmentId: s.enrollmentId, componentId: c.componentId, marks: null, status: "clear" });
          } else if (parsed.kind === "absent") {
            items.push({ subjectId: sub.subjectId, enrollmentId: s.enrollmentId, componentId: c.componentId, marks: null, status: "absent" });
          } else if (parsed.kind === "bad" || parsed.num! < 0 || parsed.num! > c.full || (!allowDecimal && !Number.isInteger(parsed.num!))) {
            setMsg({
              error: `রোল ${bn(s.roll)} (${s.name}) · ${sub.subjectName} (${KIND_BN[c.kind] ?? c.kind}): ০ থেকে ${bn(c.full)} এর মধ্যে সঠিক ${
                allowDecimal ? "সংখ্যা" : "পূর্ণসংখ্যা"
              } বা অনুপস্থিত হলে A লিখুন।`,
            });
            setBusy(false);
            return;
          } else {
            items.push({ subjectId: sub.subjectId, enrollmentId: s.enrollmentId, componentId: c.componentId, marks: parsed.num!, status: "value" });
          }
        }
      }
    }

    const r = await saveMatrixAction({ examId, sectionId, items, submitAll: andSubmit });
    setMsg(r);
    setBusy(false);
  }

  if (subjects.length === 0 || students.length === 0) {
    return (
      <p className="rounded-xl border border-[#E8D49A] bg-[#FDF9EC] p-4 text-sm text-muted">
        {students.length === 0 ? "এই শাখায় এখনো কোনো শিক্ষার্থী ভর্তি নেই।" : "এই শাখায় আপনার জন্য কোনো বিষয় নির্ধারিত নেই।"}
      </p>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9B25A] bg-[#FDF9EC] p-3 text-xs">
        <p className="font-semibold text-[#4A4535]">
          ভর্তির সময় থেকে থাকা <b>রোল</b>, <b>আইডি</b> ও <b>নাম</b> আগে থেকেই সাজানো আছে। শুধু প্রতিটি বিষয়ের ঘরে প্রাপ্ত নম্বর বসান (অনুপস্থিত হলে{" "}
          <code className="rounded bg-white px-1 font-bold text-[#111111]">A</code> লিখুন)।
        </p>
        <div className="relative">
          <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8A6410]" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="রোল, আইডি বা নাম খুঁজুন…"
            className="h-8 rounded-lg border border-[#D9C58F] bg-white pl-7 pr-2.5 text-xs"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {subjects.map((sub) => (
            <span key={sub.subjectId} className="inline-flex items-center gap-1 rounded-full border border-[#E8D49A] bg-white px-2.5 py-0.5 font-semibold">
              {isSubjectLocked(sub) && <Lock size={11} className="text-danger" />}
              {sub.subjectName}: <b className="text-[#6B4E0E]">{SUB_STATUS[sub.submissionStatus] ?? sub.submissionStatus}</b>
            </span>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => submitAll(false)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#111111] px-5 text-sm font-bold text-[#F2C230] shadow-sm hover:bg-[#2B2A25] disabled:opacity-60"
          >
            <CheckCircle2 size={15} /> {busy ? "সংরক্ষণ হচ্ছে…" : "সব নম্বর সংরক্ষণ করুন"}
          </button>
          {canEditExam && (
            <button
              type="button"
              disabled={busy}
              onClick={() => submitAll(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border-2 border-[#111111] bg-white px-4 text-sm font-bold text-[#111111] hover:bg-[#F2DA94] disabled:opacity-60"
            >
              <Send size={14} /> সংরক্ষণ ও জমা দিন
            </button>
          )}
        </div>
      </div>

      {msg?.error && <p role="alert" className="rounded-xl border border-danger bg-[#FBEDED] p-3 text-sm font-bold text-danger">{msg.error}</p>}
      {msg?.ok && <p role="status" className="rounded-xl border border-[#C8961E] bg-[#FBE9B0] p-3 text-sm font-bold text-[#111111]">{msg.ok}</p>}

      <div className="overflow-x-auto rounded-xl border border-[#D9B25A] bg-white shadow-sm">
        <table className="w-full border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-[#111111] text-[#F2C230]">
              <th rowSpan={2} className="sticky left-0 z-20 border border-[#6B4E0E] bg-[#111111] px-2.5 py-2 text-center">
                রোল
              </th>
              <th rowSpan={2} className="border border-[#6B4E0E] px-2.5 py-2 text-left">
                আইডি
              </th>
              <th rowSpan={2} className="sticky left-[46px] z-20 min-w-[140px] border border-[#6B4E0E] bg-[#111111] px-2.5 py-2 text-left">
                শিক্ষার্থীর নাম
              </th>
              {subjects.map((sub) => (
                <th key={sub.subjectId} colSpan={sub.components.length} className="border border-[#6B4E0E] px-2 py-1.5 text-center font-extrabold">
                  {sub.subjectName}
                </th>
              ))}
              <th rowSpan={2} className="border border-[#6B4E0E] px-2.5 py-2 text-center">
                মোট
              </th>
            </tr>
            <tr className="bg-[#FDF9EC] text-[11px] font-bold text-[#6B4E0E]">
              {subjects.map((sub) =>
                sub.components.map((c) => (
                  <th key={c.componentId} className="min-w-[74px] border border-[#D9C58F] px-1.5 py-1 text-center">
                    {KIND_BN[c.kind] ?? c.kind} ({bn(c.full)})
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody>
            {visibleStudents.map((s) => {
              let rowTotal = 0;
              return (
                <tr key={s.enrollmentId} className="hover:bg-[#FDF9EC]">
                  <td className="sticky left-0 z-10 border border-[#E8D49A] bg-white px-2 py-1.5 text-center font-extrabold text-[#111111]">
                    {bn(s.roll)}
                  </td>
                  <td className="border border-[#E8D49A] px-2 py-1.5 font-mono text-xs text-[#4A4535]">{s.studentCode}</td>
                  <td className="sticky left-[46px] z-10 border border-[#E8D49A] bg-white px-2.5 py-1.5 font-semibold text-[#111111]">{s.name}</td>
                  {subjects.map((sub) => {
                    const locked = isSubjectLocked(sub);
                    const eligible = !sub.groupId || sub.groupId === s.groupId;
                    return sub.components.map((c) => {
                      if (!eligible) {
                        return (
                          <td key={c.componentId} className="border border-[#E8D49A] bg-[#F5F2E8] px-1.5 py-1 text-center text-[10px] text-muted">
                            —
                          </td>
                        );
                      }
                      const k = `${s.enrollmentId}|${sub.subjectId}|${c.componentId}`;
                      const v = vals[k] ?? "";
                      const parsed = parseCell(v);
                      if (parsed.kind === "value" && parsed.num != null && parsed.num <= c.full) rowTotal += parsed.num;
                      const isMiss = parsed.kind === "clear";
                      const bad =
                        parsed.kind === "bad" ||
                        (parsed.kind === "value" && (parsed.num! < 0 || parsed.num! > c.full || (!allowDecimal && !Number.isInteger(parsed.num!))));
                      return (
                        <td key={c.componentId} className={`border border-[#E8D49A] p-1 text-center ${bad ? "bg-red-100" : isMiss ? "bg-amber-50/70" : ""}`}>
                          <input
                            type="text"
                            inputMode="text"
                            disabled={locked}
                            value={v}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setVals((prev) => ({ ...prev, [k]: nextVal }));
                            }}
                            placeholder="—"
                            aria-label={`${s.name} ${sub.subjectName} ${KIND_BN[c.kind] ?? c.kind}`}
                            className={`h-8 w-16 rounded border text-center text-xs font-bold ${
                              bad ? "border-danger bg-white text-danger" : parsed.kind === "absent" ? "border-[#6B4E0E] bg-[#EFEAD9]" : "border-[#D9C58F] bg-white"
                            } disabled:opacity-60`}
                          />
                        </td>
                      );
                    });
                  })}
                  <td className="border border-[#E8D49A] bg-[#FDF9EC] px-2 py-1.5 text-center font-extrabold text-[#111111]">
                    {bn(Math.round(rowTotal * 100) / 100)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
