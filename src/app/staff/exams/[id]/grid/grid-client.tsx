"use client";

import { useState } from "react";
import { saveGridAction } from "@/app/staff/super-actions";
import type { GridEntryInput } from "@/lib/services/marks";

interface Comp {
  componentId: string;
  kind: string;
  full: number;
}
interface Stu {
  enrollmentId: string;
  roll: number;
  name: string;
}
interface Existing {
  enrollmentId: string;
  componentId: string;
  marks: number | null;
  status: string;
}

const KIND_BN: Record<string, string> = {
  mcq: "MCQ",
  cq: "CQ",
  practical: "ব্যবহারিক",
  viva: "মৌখিক",
  total: "মোট",
};

export function MarksGridClient({
  examId,
  sectionId,
  subjectId,
  allowDecimal,
  locked,
  components,
  students,
  initialMarks,
}: {
  examId: string;
  sectionId: string;
  subjectId: string;
  allowDecimal: boolean;
  locked: boolean;
  components: Comp[];
  students: Stu[];
  initialMarks: Existing[];
}) {
  const initVal = () => {
    const m: Record<string, string> = {};
    const abs: Record<string, boolean> = {};
    for (const e of initialMarks) {
      const key = `${e.enrollmentId}|${e.componentId}`;
      if (e.status === "absent") abs[key] = true;
      else if (e.status === "value" && e.marks != null) m[key] = String(e.marks);
    }
    return { m, abs };
  };

  const [init] = useState(initVal);
  const [vals, setVals] = useState<Record<string, string>>(init.m);
  const [absent, setAbsent] = useState<Record<string, boolean>>(init.abs);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);

  function setStudentAbsent(enrollmentId: string, checked: boolean) {
    setAbsent((prev) => {
      const next = { ...prev };
      for (const c of components) next[`${enrollmentId}|${c.componentId}`] = checked;
      return next;
    });
    if (checked) {
      setVals((prev) => {
        const next = { ...prev };
        for (const c of components) next[`${enrollmentId}|${c.componentId}`] = "";
        return next;
      });
    }
  }

  async function save() {
    setBusy(true);
    setMsg(null);
    const items: GridEntryInput[] = [];
    for (const s of students) {
      for (const c of components) {
        const key = `${s.enrollmentId}|${c.componentId}`;
        if (absent[key]) {
          items.push({ enrollmentId: s.enrollmentId, componentId: c.componentId, marks: null, status: "absent" });
        } else {
          const raw = (vals[key] ?? "").trim();
          if (raw === "") {
            items.push({ enrollmentId: s.enrollmentId, componentId: c.componentId, marks: null, status: "clear" });
          } else {
            const latin = raw.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
            const n = Number(latin);
            if (Number.isNaN(n) || n < 0 || n > c.full || (!allowDecimal && !Number.isInteger(n))) {
              setMsg({ error: `রোল ${s.roll} (${s.name}) · ${KIND_BN[c.kind] ?? c.kind}: ০ থেকে ${c.full} এর মধ্যে সঠিক ${allowDecimal ? "সংখ্যা" : "পূর্ণসংখ্যা"} দিন।` });
              setBusy(false);
              return;
            }
            items.push({ enrollmentId: s.enrollmentId, componentId: c.componentId, marks: n, status: "value" });
          }
        }
      }
    }
    const r = await saveGridAction({ examId, sectionId, subjectId, items });
    setMsg(r);
    setBusy(false);
  }

  const missingCount = students.reduce((acc, s) => {
    const miss = components.some((c) => {
      const k = `${s.enrollmentId}|${c.componentId}`;
      return !absent[k] && !(vals[k] ?? "").trim();
    });
    return acc + (miss ? 1 : 0);
  }, 0);

  return (
    <div className="grid gap-4">
      {locked && (
        <p className="rounded-xl border border-danger bg-[#FBEDED] p-3 text-sm font-semibold text-danger">
          এই বিষয়ের নম্বর ইতিমধ্যে জমা দেওয়া হয়েছে। পরিবর্তনের জন্য অ্যাডমিন প্যানেল থেকে খুলুন বা অনুরোধ পাঠান।
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-[#4A4535]">
          ফাঁকা ঘরগুলো লাল রঙে চিহ্নিত। শিক্ষার্থী অনুপস্থিত থাকলে ডানের <b>অনুপস্থিত</b> ঘরে টিক দিন।{" "}
          {missingCount > 0 ? <span className="font-bold text-danger">({missingCount} জনের নম্বর বাকি)</span> : <span className="font-bold text-[#8A6410]">(সবার নম্বর দেওয়া আছে ✓)</span>}
        </p>
        {!locked && (
          <button type="button" onClick={save} disabled={busy} className="h-11 rounded-lg bg-[#111111] px-6 text-sm font-bold text-[#F2C230] shadow hover:bg-[#2B2A25] disabled:opacity-60">
            {busy ? "সংরক্ষণ হচ্ছে…" : "নম্বর সংরক্ষণ করুন"}
          </button>
        )}
      </div>

      {msg?.error && <p role="alert" className="rounded-xl border border-danger bg-[#FBEDED] p-3 text-sm font-bold text-danger">{msg.error}</p>}
      {msg?.ok && <p role="status" className="rounded-xl border border-[#C8961E] bg-[#FBE9B0] p-3 text-sm font-bold text-[#111111]">{msg.ok}</p>}

      <div className="overflow-x-auto rounded-xl border border-[#D9B25A] bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="border p-2.5 text-left">রোল</th>
              <th className="border p-2.5 text-left">শিক্ষার্থীর নাম</th>
              {components.map((c) => (
                <th key={c.componentId} className="border p-2.5 text-center">
                  {KIND_BN[c.kind] ?? c.kind} <span className="block text-xs font-normal text-[#6B4E0E]">(পূর্ণমান {c.full})</span>
                </th>
              ))}
              <th className="border p-2.5 text-center">মোট</th>
              <th className="border p-2.5 text-center">অনুপস্থিত</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => {
              const isAbs = components.every((c) => absent[`${s.enrollmentId}|${c.componentId}`]);
              const rowTotal = components.reduce((n, c) => {
                const raw = (vals[`${s.enrollmentId}|${c.componentId}`] ?? "").trim().replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
                const v = Number(raw);
                return n + (!raw || Number.isNaN(v) ? 0 : v);
              }, 0);
              return (
                <tr key={s.enrollmentId} className="hover:bg-[#FDF9EC]">
                  <td className="border p-2 font-bold">{s.roll}</td>
                  <td className="border p-2 font-semibold">{s.name}</td>
                  {components.map((c) => {
                    const k = `${s.enrollmentId}|${c.componentId}`;
                    const v = vals[k] ?? "";
                    const isMiss = !absent[k] && v.trim() === "";
                    const numVal = Number(v.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))));
                    const bad = !absent[k] && v.trim() !== "" && (Number.isNaN(numVal) || numVal < 0 || numVal > c.full);
                    return (
                      <td key={c.componentId} className={`border p-1.5 text-center ${bad ? "bg-red-100" : isMiss ? "bg-amber-50" : ""}`}>
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={locked || absent[k]}
                          value={absent[k] ? "অনু." : v}
                          onChange={(e) => {
                            const val = e.target.value;
                            setVals((prev) => ({ ...prev, [k]: val }));
                          }}
                          placeholder="—"
                          className={`h-9 w-20 rounded border text-center font-bold ${bad ? "border-danger bg-white text-danger" : isMiss ? "border-amber-400 bg-white" : "border-[#D9C58F] bg-white"}`}
                        />
                      </td>
                    );
                  })}
                  <td className="border p-2 text-center font-extrabold">{isAbs ? "অনু." : rowTotal}</td>
                  <td className="border p-2 text-center">
                    <input
                      type="checkbox"
                      disabled={locked}
                      checked={isAbs}
                      onChange={(e) => setStudentAbsent(s.enrollmentId, e.target.checked)}
                      aria-label={`${s.name} অনুপস্থিত`}
                      className="h-5 w-5"
                    />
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
