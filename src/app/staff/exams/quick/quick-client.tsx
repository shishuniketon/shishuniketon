"use client";

import {
  Award,
  CheckCircle2,
  Download,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  Globe,
  Loader2,
  Plus,
  Rocket,
  Save,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { inputCls } from "@/components/action-form";
import { saveQuickResultAction } from "@/app/staff/super-actions";
import type { QuickLoadedContext, QuickSavePayload } from "@/lib/services/quick-results";

const bn = (n: number | string | null | undefined) =>
  n == null ? "—" : String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
const ordinal = (p: number) => (p === 1 ? "১ম স্থান" : p === 2 ? "২য় স্থান" : p === 3 ? "৩য় স্থান" : `${bn(p)}তম`);

interface ChipDef {
  label: string;
  name: string;
  components: { kind: "mcq" | "cq" | "practical" | "viva" | "total"; full: number }[];
}

const SUBJECT_CHIPS: ChipDef[] = [
  { label: "বাংলা (১০০)", name: "বাংলা", components: [{ kind: "total", full: 100 }] },
  { label: "বাংলা (CQ ৭০ + MCQ ৩০)", name: "বাংলা", components: [{ kind: "cq", full: 70 }, { kind: "mcq", full: 30 }] },
  { label: "ইংরেজি (১০০)", name: "ইংরেজি", components: [{ kind: "total", full: 100 }] },
  { label: "গণিত (১০০)", name: "গণিত", components: [{ kind: "total", full: 100 }] },
  { label: "গণিত (CQ ৭০ + MCQ ৩০)", name: "গণিত", components: [{ kind: "cq", full: 70 }, { kind: "mcq", full: 30 }] },
  { label: "বিজ্ঞান (CQ ৭০ + MCQ ৩০)", name: "বিজ্ঞান", components: [{ kind: "cq", full: 70 }, { kind: "mcq", full: 30 }] },
  { label: "বাংলাদেশ ও বিশ্বপরিচয় (১০০)", name: "বাংলাদেশ ও বিশ্বপরিচয়", components: [{ kind: "total", full: 100 }] },
  { label: "ধর্ম ও নৈতিক শিক্ষা (১০০)", name: "ধর্ম ও নৈতিক শিক্ষা", components: [{ kind: "total", full: 100 }] },
  { label: "ICT (MCQ ২৫ + ব্যব. ২৫)", name: "তথ্য ও যোগাযোগ প্রযুক্তি", components: [{ kind: "mcq", full: 25 }, { kind: "practical", full: 25 }] },
  { label: "সমাজ (১০০)", name: "সমাজ", components: [{ kind: "total", full: 100 }] },
];

const KIND_BN: Record<string, string> = { mcq: "MCQ", cq: "CQ (লিখিত)", practical: "ব্যবহারিক", viva: "মৌখিক", total: "পূর্ণমান" };

interface UiCol {
  key: string;
  subjectId: string | null;
  componentId: string | null;
  subjectName: string;
  kind: string;
  fullMarks: number;
}

interface UiRow {
  uid: string;
  enrollmentId: string | null;
  roll: string;
  name: string;
  studentCode: string;
  fatherName: string;
  phone: string;
  marks: Record<string, string>;
}

function buildRowsFromContext(ctx: QuickLoadedContext): UiRow[] {
  if (ctx.students.length > 0) {
    return ctx.students.map((st) => {
      const m: Record<string, string> = {};
      for (const col of ctx.columns) {
        const key = `${col.subjectId}|${col.componentId}`;
        const existing = ctx.marks[`${st.enrollmentId}|${col.componentId}`];
        if (existing !== undefined) m[key] = existing;
      }
      return {
        uid: st.enrollmentId,
        enrollmentId: st.enrollmentId,
        roll: String(st.roll),
        name: st.name,
        studentCode: st.studentCode,
        fatherName: st.fatherName,
        phone: st.phone,
        marks: m,
      };
    });
  }
  return Array.from({ length: 5 }, (_, i) => ({
    uid: `blank-${i + 1}`,
    enrollmentId: null,
    roll: String(i + 1),
    name: "",
    studentCode: "",
    fatherName: "",
    phone: "",
    marks: {},
  }));
}

function buildColsFromContext(ctx: QuickLoadedContext): UiCol[] {
  if (ctx.columns.length > 0) {
    return ctx.columns.map((c) => ({
      key: `${c.subjectId}|${c.componentId}`,
      subjectId: c.subjectId,
      componentId: c.componentId,
      subjectName: c.subjectName,
      kind: c.kind,
      fullMarks: c.fullMarks,
    }));
  }
  return [
    { key: "init-bn", subjectId: null, componentId: null, subjectName: "বাংলা", kind: "total", fullMarks: 100 },
    { key: "init-en", subjectId: null, componentId: null, subjectName: "ইংরেজি", kind: "total", fullMarks: 100 },
    { key: "init-ma", subjectId: null, componentId: null, subjectName: "গণিত", kind: "total", fullMarks: 100 },
  ];
}

const uidKey = () => `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
const toLatNum = (v: string) => Number(v.trim().replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)))) || 0;

export function QuickResultClient({
  sessions,
  defaultSessionId,
  classes,
  exams,
  initialContext,
}: {
  sessions: { id: string; name: string }[];
  defaultSessionId: string;
  classes: { id: string; name: string }[];
  exams: { id: string; name: string; type: string; sessionId: string; status: string }[];
  initialContext: QuickLoadedContext;
}) {
  const [classList, setClassList] = useState(classes);
  const [examList, setExamList] = useState(exams);
  const [examId, setExamId] = useState<string>(initialContext.examId);
  const [newExamName, setNewExamName] = useState("");
  const [newExamType, setNewExamType] = useState("Half-Yearly");
  const [passPercent, setPassPercent] = useState(String(initialContext.examPassPercent));
  const [allowDecimal, setAllowDecimal] = useState(initialContext.examAllowDecimal);

  const [sessionId, setSessionId] = useState(defaultSessionId);
  const [classId, setClassId] = useState<string>(initialContext.classId || "new");
  const [newClassName, setNewClassName] = useState("");
  const [sections, setSections] = useState(initialContext.sections);
  const [sectionId, setSectionId] = useState<string>(initialContext.pickedSectionId ?? "none");
  const [newSectionName, setNewSectionName] = useState("");

  const [cols, setCols] = useState<UiCol[]>(() => buildColsFromContext(initialContext));
  const [rows, setRows] = useState<UiRow[]>(() => buildRowsFromContext(initialContext));
  const [showExtraCols, setShowExtraCols] = useState(false);

  const [customSubName, setCustomSubName] = useState("");
  const [customMode, setCustomMode] = useState<"total" | "split">("split");
  const [customSubFull, setCustomSubFull] = useState("100");
  const [customCq, setCustomCq] = useState("70");
  const [customMcq, setCustomMcq] = useState("30");
  const [customPrac, setCustomPrac] = useState("0");
  const [customViva, setCustomViva] = useState("0");

  const [loadingCtx, setLoadingCtx] = useState(false);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetNotice, setSheetNotice] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [savedOutcome, setSavedOutcome] = useState<Awaited<ReturnType<typeof saveQuickResultAction>>["result"] | null>(null);

  async function reloadContext(nextExam: string, nextSession: string, nextClass: string, nextSection?: string | null) {
    if (!nextClass || nextClass === "new") {
      setSections([]);
      setSectionId("none");
      return;
    }
    setLoadingCtx(true);
    setErr("");
    setSheetNotice("");
    try {
      const qs = new URLSearchParams({ sessionId: nextSession, classId: nextClass, examId: nextExam });
      if (nextSection && nextSection !== "new") qs.set("sectionId", nextSection);
      const res = await fetch(`/api/staff/quick-result-data?${qs.toString()}`);
      if (res.ok) {
        const ctx = (await res.json()) as QuickLoadedContext;
        setSections(ctx.sections);
        setSectionId(ctx.pickedSectionId ?? "none");
        if (nextExam !== "new") {
          setPassPercent(String(ctx.examPassPercent));
          setAllowDecimal(ctx.examAllowDecimal);
        }
        setCols(buildColsFromContext(ctx));
        setRows(buildRowsFromContext(ctx));
      }
    } finally {
      setLoadingCtx(false);
    }
  }

  function addSubjectGroup(name: string, components: { kind: string; full: number }[]) {
    const cleanName = name.trim();
    const norm = cleanName.toLowerCase();
    if (!cleanName || components.length === 0) return;

    const existing = cols.filter((c) => c.subjectName.trim().toLowerCase() === norm);
    const targetSig = components.map((c) => `${c.kind}:${c.full}`).join(",");
    const currentSig = existing.map((c) => `${c.kind}:${c.fullMarks}`).join(",");
    if (existing.length > 0 && targetSig === currentSig) return;

    const preservedSubjectId = existing.find((e) => e.subjectId)?.subjectId ?? null;
    const newGroup: UiCol[] = components.map((comp) => ({
      key: uidKey(),
      subjectId: preservedSubjectId,
      componentId: existing.find((e) => e.kind === comp.kind)?.componentId ?? null,
      subjectName: cleanName,
      kind: comp.kind,
      fullMarks: comp.full,
    }));

    setCols((prev) => {
      if (existing.length === 0) return [...prev, ...newGroup];
      const firstIdx = prev.findIndex((c) => c.subjectName.trim().toLowerCase() === norm);
      const without = prev.filter((c) => c.subjectName.trim().toLowerCase() !== norm);
      without.splice(firstIdx < 0 ? without.length : firstIdx, 0, ...newGroup);
      return without;
    });

    // Migrate already-typed marks from replaced column keys into matching new keys so typed marks are never lost
    if (existing.length > 0) {
      const oldTotalCol = existing.find((e) => e.kind === "total");
      setRows((prevRows) =>
        prevRows.map((r) => {
          const nextMarks = { ...r.marks };
          for (const nc of newGroup) {
            const sameKindOld = existing.find((e) => e.kind === nc.kind);
            const val = sameKindOld ? r.marks[sameKindOld.key] : nc.kind === "cq" && oldTotalCol ? r.marks[oldTotalCol.key] : undefined;
            if (val !== undefined && val !== "") nextMarks[nc.key] = val;
          }
          return { ...r, marks: nextMarks };
        }),
      );
    }
  }

  function splitColumnAddMcq(colKey: string) {
    const idx = cols.findIndex((c) => c.key === colKey);
    if (idx === -1) return;
    const target = cols[idx];
    const norm = target.subjectName.trim().toLowerCase();
    if (cols.some((c) => c.subjectName.trim().toLowerCase() === norm && c.kind === "mcq")) return;

    if (target.kind === "total") {
      const cqFull = target.fullMarks > 40 ? target.fullMarks - 30 : Math.max(1, Math.round(target.fullMarks * 0.7));
      const mcqFull = Math.max(1, target.fullMarks - cqFull);
      const newCqKey = uidKey();
      const newMcqKey = uidKey();
      setCols((prev) => {
        const next = [...prev];
        next.splice(
          idx,
          1,
          { ...target, key: newCqKey, componentId: null, kind: "cq", fullMarks: cqFull },
          { key: newMcqKey, subjectId: target.subjectId, componentId: null, subjectName: target.subjectName, kind: "mcq", fullMarks: mcqFull },
        );
        return next;
      });
      setRows((prevRows) =>
        prevRows.map((r) => {
          const oldVal = r.marks[colKey];
          if (!oldVal) return r;
          return { ...r, marks: { ...r.marks, [newCqKey]: oldVal } };
        }),
      );
      return;
    }

    setCols((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, {
        key: uidKey(),
        subjectId: target.subjectId,
        componentId: null,
        subjectName: target.subjectName,
        kind: "mcq",
        fullMarks: 30,
      });
      return next;
    });
  }

  function addCustomSubject() {
    const nm = customSubName.trim();
    if (!nm) return;
    if (customMode === "total") {
      const full = Math.min(1000, Math.max(1, toLatNum(customSubFull) || 100));
      addSubjectGroup(nm, [{ kind: "total", full }]);
    } else {
      const comps: { kind: string; full: number }[] = [];
      const cq = toLatNum(customCq);
      const mcq = toLatNum(customMcq);
      const prac = toLatNum(customPrac);
      const viva = toLatNum(customViva);
      if (cq > 0) comps.push({ kind: "cq", full: Math.min(1000, cq) });
      if (mcq > 0) comps.push({ kind: "mcq", full: Math.min(1000, mcq) });
      if (prac > 0) comps.push({ kind: "practical", full: Math.min(1000, prac) });
      if (viva > 0) comps.push({ kind: "viva", full: Math.min(1000, viva) });
      if (comps.length === 0) {
        setErr("CQ বা MCQ-এর অন্তত একটি পূর্ণমান ০-এর বেশি দিন।");
        return;
      }
      setErr("");
      addSubjectGroup(nm, comps);
    }
    setCustomSubName("");
  }

  function removeColumn(colKey: string) {
    if (cols.length <= 1) return;
    setCols((prev) => prev.filter((c) => c.key !== colKey));
  }

  async function downloadQuickSheet(format: "xlsx" | "csv" | "tsv") {
    setSheetBusy(true);
    setErr("");
    try {
      const className = classId === "new" ? (newClassName.trim() || "NewClass") : (classList.find((c) => c.id === classId)?.name ?? "Class");
      const secName = sectionId === "new" ? newSectionName : sectionId === "none" ? "" : (sections.find((s) => s.id === sectionId)?.name ?? "");
      const res = await fetch("/api/staff/quick-result-sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format,
          className,
          sectionName: secName,
          columns: cols,
          students: rows.map((r) => ({
            enrollmentId: r.enrollmentId,
            roll: toLatNum(r.roll) || 1,
            name: r.name,
            studentCode: r.studentCode,
            fatherName: r.fatherName,
            phone: r.phone,
            marks: r.marks,
          })),
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setErr(j.error ?? "ফাইল ডাউনলোড করা যায়নি।");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ResultSheet_${className.replace(/\s+/g, "_")}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setSheetBusy(false);
    }
  }

  async function handleSheetUpload(file: File | undefined) {
    if (!file) return;
    setSheetBusy(true);
    setErr("");
    setSheetNotice("");
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("existingColumns", JSON.stringify(cols));
      const res = await fetch("/api/staff/quick-result-sheet", { method: "POST", body: fd });
      const data = (await res.json()) as {
        error?: string;
        columns?: UiCol[];
        students?: {
          roll: number;
          name: string;
          studentCode?: string;
          fatherName?: string;
          phone?: string;
          marks: Record<string, string>;
        }[];
      };
      if (!res.ok || !data.columns || !data.students) {
        setErr(data.error ?? "ফাইলটি পড়া যায়নি।");
        return;
      }

      const byRollEnr = new Map<number, string>();
      const byCodeEnr = new Map<string, string>();
      for (const existingRow of rows) {
        if (existingRow.enrollmentId) {
          const rn = toLatNum(existingRow.roll);
          if (rn > 0) byRollEnr.set(rn, existingRow.enrollmentId);
          if (existingRow.studentCode.trim()) byCodeEnr.set(existingRow.studentCode.trim().toLowerCase(), existingRow.enrollmentId);
        }
      }

      const nextRows: UiRow[] = data.students.map((st, idx) => {
        const matchedEnrId =
          (st.studentCode?.trim() ? byCodeEnr.get(st.studentCode.trim().toLowerCase()) : undefined) ?? byRollEnr.get(st.roll) ?? null;
        return {
          uid: `imp_${idx}_${Date.now()}`,
          enrollmentId: matchedEnrId,
          roll: String(st.roll),
          name: st.name,
          studentCode: st.studentCode ?? "",
          fatherName: st.fatherName ?? "",
          phone: st.phone ?? "",
          marks: st.marks ?? {},
        };
      });

      if (nextRows.some((r) => r.fatherName || r.phone)) {
        setShowExtraCols(true);
      }
      setCols(data.columns);
      setRows(nextRows);
      const uniqueSubCount = new Set(data.columns.map((c) => c.subjectName.trim().toLowerCase())).size;
      setSheetNotice(
        `ফাইল থেকে ${bn(nextRows.length)} জন শিক্ষার্থী এবং ${bn(uniqueSubCount)}টি বিষয় (${bn(data.columns.length)} কলাম) লোড হয়েছে। নিচে দেখে "সংরক্ষণ ও লাইভ প্রকাশ করুন" ক্লিক করুন!`,
      );
    } finally {
      setSheetBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function addBlankRows(count: number) {
    setRows((prev) => {
      const maxRoll = prev.reduce((m, r) => Math.max(m, Number(r.roll) || 0), 0);
      const extra: UiRow[] = Array.from({ length: count }, (_, i) => ({
        uid: `new-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        enrollmentId: null,
        roll: String(maxRoll + i + 1),
        name: "",
        studentCode: "",
        fatherName: "",
        phone: "",
        marks: {},
      }));
      return [...prev, ...extra];
    });
  }

  function removeRow(uid: string) {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.uid !== uid) : prev));
  }

  function updateMark(uid: string, colKey: string, val: string) {
    setRows((prev) => prev.map((r) => (r.uid === uid ? { ...r, marks: { ...r.marks, [colKey]: val } } : r)));
  }

  function rowTotalMarks(r: UiRow): number {
    let sum = 0;
    for (const c of cols) {
      const raw = String(r.marks[c.key] ?? "").trim().replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
      const n = Number(raw);
      if (raw !== "" && Number.isFinite(n) && n >= 0) sum += n;
    }
    return Math.round(sum * 100) / 100;
  }

  // Group contiguous columns sharing the same subject for clear multi-component headers (CQ + MCQ)
  const headerGroups: { subjectName: string; cols: UiCol[] }[] = [];
  for (const c of cols) {
    const last = headerGroups[headerGroups.length - 1];
    if (last && last.subjectName.trim().toLowerCase() === c.subjectName.trim().toLowerCase()) {
      last.cols.push(c);
    } else {
      headerGroups.push({ subjectName: c.subjectName, cols: [c] });
    }
  }
  const hasSplitCols = cols.some((c) => c.kind !== "total");

  async function handleSave(publishLive: boolean) {
    setSaving(true);
    setErr("");
    setSavedOutcome(null);

    const nonEmptyRows = rows.filter(
      (r) => r.name.trim() !== "" || Object.values(r.marks ?? {}).some((v) => String(v ?? "").trim() !== ""),
    );
    if (nonEmptyRows.length === 0) {
      setErr("কমপক্ষে একজন শিক্ষার্থীর রোল, নাম ও নম্বর লিখুন।");
      setSaving(false);
      return;
    }
    const missingNameRow = nonEmptyRows.find((r) => !r.name.trim());
    if (missingNameRow) {
      setErr(`রোল ${missingNameRow.roll || "?"}-এর ঘরে নম্বর লিখেছেন, কিন্তু শিক্ষার্থীর নাম লিখেননি — নাম লিখে আবার চেষ্টা করুন।`);
      setSaving(false);
      return;
    }

    const payload: Omit<QuickSavePayload, "userId"> = {
      examId,
      newExamName: examId === "new" ? newExamName : undefined,
      newExamType: examId === "new" ? newExamType : undefined,
      passPercent: Math.min(100, Math.max(0, Number(passPercent) || 33)),
      allowDecimal,
      sessionId,
      classId,
      newClassName: classId === "new" ? newClassName : undefined,
      sectionId: sectionId || "none",
      newSectionName: sectionId === "new" ? newSectionName : undefined,
      columns: cols.map((c) => ({
        key: c.key,
        subjectId: c.subjectId,
        componentId: c.componentId,
        subjectName: c.subjectName,
        kind: c.kind,
        fullMarks: Number(c.fullMarks) || 100,
      })),
      students: nonEmptyRows.map((r) => ({
        enrollmentId: r.enrollmentId,
        roll: toLatNum(String(r.roll)) || 0,
        name: r.name.trim(),
        studentCode: r.studentCode.trim() || undefined,
        fatherName: r.fatherName.trim() || undefined,
        phone: r.phone.trim() || undefined,
        marks: r.marks,
      })),
      publishLive,
    };

    const res = await saveQuickResultAction(payload);
    setSaving(false);
    if (res.error) {
      setErr(res.error);
      return;
    }
    if (res.result) {
      setSavedOutcome(res.result);
      const nextClsId = res.result.classId;
      if (classId === "new") {
        setClassList((prev) =>
          prev.some((c) => c.id === nextClsId) ? prev : [...prev, { id: nextClsId, name: res.result!.className }],
        );
        setClassId(nextClsId);
      }
      if (examId === "new") {
        setExamList((prev) => [
          {
            id: res.result!.examId,
            name: res.result!.examName,
            type: newExamType,
            sessionId,
            status: res.result!.published ? "published" : "mark_collection",
          },
          ...prev,
        ]);
        setExamId(res.result.examId);
      }
      await reloadContext(res.result.examId, sessionId, nextClsId, res.result.sectionId);
    }
  }

  const card = "rounded-2xl border border-[#D9B25A] bg-white p-5 shadow-sm";

  return (
    <div className="grid gap-6">
      {/* Step 1: Cascading Exam -> Year -> Class -> Section */}
      <section className={card}>
        <h2 className="text-base font-extrabold text-[#111111]">ধাপ ১: পরীক্ষা, শিক্ষাবর্ষ, শ্রেণি ও শাখা নির্বাচন করুন</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs font-bold text-[#4A4535]">
            শিক্ষাবর্ষ (সাল)
            <select
              value={sessionId}
              onChange={(e) => {
                const v = e.target.value;
                setSessionId(v);
                void reloadContext(examId, v, classId, sectionId);
              }}
              className={inputCls}
            >
              {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>

          <label className="block text-xs font-bold text-[#4A4535]">
            পরীক্ষা
            <select
              value={examId}
              onChange={(e) => {
                const v = e.target.value;
                setExamId(v);
                void reloadContext(v, sessionId, classId, sectionId);
              }}
              className={inputCls}
            >
              <option value="new">➕ নতুন পরীক্ষা তৈরি করুন</option>
              {examList.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} {ex.status === "published" ? "✓ (লাইভ)" : ""}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-bold text-[#4A4535]">
            ১ম: শ্রেণি (Class) সিলেক্ট করুন
            <select
              value={classId}
              onChange={(e) => {
                const nextCls = e.target.value;
                setClassId(nextCls);
                void reloadContext(examId, sessionId, nextCls, null);
              }}
              className={inputCls}
            >
              {classList.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="new">➕ নতুন শ্রেণি যোগ করুন</option>
            </select>
          </label>

          <label className="block text-xs font-bold text-[#4A4535]">
            ২য়: শাখা (Section) সিলেক্ট করুন
            <select
              value={sectionId}
              onChange={(e) => {
                const nextSec = e.target.value;
                setSectionId(nextSec);
                void reloadContext(examId, sessionId, classId, nextSec);
              }}
              className={inputCls}
            >
              {sections.map((sec) => <option key={sec.id} value={sec.id}>শাখা {sec.name}</option>)}
              <option value="none">আলাদা শাখা নেই (শুধু শ্রেণি)</option>
              <option value="new">➕ নতুন শাখা যোগ করুন</option>
            </select>
          </label>
        </div>

        {(examId === "new" || classId === "new" || sectionId === "new") && (
          <div className="mt-3 grid gap-3 rounded-xl border border-[#E8D49A] bg-[#FDF9EC] p-3 sm:grid-cols-2 lg:grid-cols-4">
            {examId === "new" && (
              <>
                <label className="block text-xs font-bold">
                  নতুন পরীক্ষার নাম *
                  <input value={newExamName} onChange={(e) => setNewExamName(e.target.value)} placeholder="যেমন: অর্ধবার্ষিক পরীক্ষা ২০২৬" className={inputCls} />
                </label>
                <label className="block text-xs font-bold">
                  পরীক্ষার ধরন
                  <select value={newExamType} onChange={(e) => setNewExamType(e.target.value)} className={inputCls}>
                    <option value="Half-Yearly">অর্ধবার্ষিক (Half-Yearly)</option>
                    <option value="Annual">বার্ষিক (Annual)</option>
                    <option value="Class Test">শ্রেণি পরীক্ষা (Class Test)</option>
                    <option value="Unit/Term">সাময়িক পরীক্ষা (Unit/Term)</option>
                    <option value="Model Test">মডেল টেস্ট (Model Test)</option>
                  </select>
                </label>
              </>
            )}
            {classId === "new" && (
              <label className="block text-xs font-bold">
                নতুন শ্রেণির নাম *
                <input value={newClassName} onChange={(e) => setNewClassName(e.target.value)} placeholder="যেমন: ষষ্ঠ / Class 6" className={inputCls} />
              </label>
            )}
            {sectionId === "new" && (
              <label className="block text-xs font-bold">
                নতুন শাখার নাম *
                <input value={newSectionName} onChange={(e) => setNewSectionName(e.target.value)} placeholder="যেমন: ক বা খ বা A" className={inputCls} />
              </label>
            )}
            <label className="block text-xs font-bold">
              পাসের হার (%)
              <input type="number" min="0" max="100" value={passPercent} onChange={(e) => setPassPercent(e.target.value)} className={inputCls} />
            </label>
          </div>
        )}

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#111111]">
            <input type="checkbox" checked={allowDecimal} onChange={(e) => setAllowDecimal(e.target.checked)} className="accent-[#C8961E]" />
            দশমিক নম্বর (যেমন ৭.৫) অনুমোদিত
          </label>
          {loadingCtx && <span className="inline-flex items-center gap-1 font-bold text-[#8A6410]"><Loader2 size={13} className="animate-spin" /> তথ্য লোড হচ্ছে…</span>}
        </div>
      </section>

      {/* Step 2: Click-to-Add Subjects & MCQ / CQ Components */}
      <section className={card}>
        <h2 className="text-base font-extrabold text-[#111111]">ধাপ ২: ক্লিক করে রেজাল্টের বিষয় ও MCQ / CQ যোগ করুন</h2>
        <p className="mt-0.5 text-xs text-muted">
          একক নম্বর অথবা লিখিত (CQ) + MCQ আলাদা নম্বরসহ বিষয়ে ক্লিক করুন — নিচের টেবিলে অটো ঘর তৈরি হবে। চাইলে টেবিলের কলাম থেকেও <b>+ MCQ</b> যোগ করতে পারবেন।
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {SUBJECT_CHIPS.map((ch) => {
            const sig = ch.components.map((x) => `${x.kind}:${x.full}`).join(",");
            const currentForSub = cols.filter((c) => c.subjectName.trim().toLowerCase() === ch.name.toLowerCase());
            const exactAdded = currentForSub.length > 0 && currentForSub.map((x) => `${x.kind}:${x.fullMarks}`).join(",") === sig;
            return (
              <button
                key={ch.label}
                type="button"
                onClick={() => addSubjectGroup(ch.name, ch.components)}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                  exactAdded ? "border-[#137333] bg-[#E6F4EA] text-[#137333]" : "border-[#C8961E] bg-[#FDF9EC] text-[#111111] hover:bg-[#F2DA94]"
                }`}
              >
                {exactAdded ? "✓" : "+"} {ch.label}
              </button>
            );
          })}
        </div>

        <div className="mt-4 rounded-xl border border-[#E8D49A] bg-[#FDF9EC] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#111111]">কাস্টম বিষয় ও অংশ (MCQ / CQ / ব্যবহারিক / মৌখিক) যোগ করুন:</span>
            <div className="inline-flex rounded-lg border border-[#D9C58F] bg-white p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setCustomMode("split")}
                className={`rounded-md px-2.5 py-1 transition-colors ${customMode === "split" ? "bg-[#111111] text-[#F2C230]" : "text-[#4A4535] hover:bg-[#FDF9EC]"}`}
              >
                MCQ + লিখিত (CQ) আলাদা
              </button>
              <button
                type="button"
                onClick={() => setCustomMode("total")}
                className={`rounded-md px-2.5 py-1 transition-colors ${customMode === "total" ? "bg-[#111111] text-[#F2C230]" : "text-[#4A4535] hover:bg-[#FDF9EC]"}`}
              >
                একক মোট নম্বর
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-end gap-2">
            <label className="text-xs font-bold text-[#4A4535]">
              বিষয়ের নাম
              <input
                value={customSubName}
                onChange={(e) => setCustomSubName(e.target.value)}
                placeholder="যেমন: পদার্থবিজ্ঞান / বাংলা"
                className="mt-1 block h-9 w-48 rounded-lg border border-[#D9C58F] bg-white px-2.5 text-sm"
              />
            </label>

            {customMode === "total" ? (
              <label className="text-xs font-bold text-[#4A4535]">
                মোট পূর্ণমান
                <input
                  type="number"
                  min="1"
                  max="1000"
                  value={customSubFull}
                  onChange={(e) => setCustomSubFull(e.target.value)}
                  className="mt-1 block h-9 w-24 rounded-lg border border-[#D9C58F] bg-white px-2.5 text-sm"
                />
              </label>
            ) : (
              <>
                <label className="text-xs font-bold text-[#4A4535]">
                  CQ / লিখিত
                  <input
                    type="number"
                    min="0"
                    max="1000"
                    value={customCq}
                    onChange={(e) => setCustomCq(e.target.value)}
                    className="mt-1 block h-9 w-20 rounded-lg border border-[#D9C58F] bg-white px-2 text-sm text-center"
                  />
                </label>
                <label className="text-xs font-bold text-[#4A4535]">
                  MCQ
                  <input
                    type="number"
                    min="0"
                    max="1000"
                    value={customMcq}
                    onChange={(e) => setCustomMcq(e.target.value)}
                    className="mt-1 block h-9 w-20 rounded-lg border border-[#D9C58F] bg-white px-2 text-sm text-center"
                  />
                </label>
                <label className="text-xs font-bold text-[#4A4535]">
                  ব্যবহারিক (ঐচ্ছিক)
                  <input
                    type="number"
                    min="0"
                    max="1000"
                    value={customPrac}
                    onChange={(e) => setCustomPrac(e.target.value)}
                    className="mt-1 block h-9 w-20 rounded-lg border border-[#D9C58F] bg-white px-2 text-sm text-center"
                  />
                </label>
                <label className="text-xs font-bold text-[#4A4535]">
                  মৌখিক (ঐচ্ছিক)
                  <input
                    type="number"
                    min="0"
                    max="1000"
                    value={customViva}
                    onChange={(e) => setCustomViva(e.target.value)}
                    className="mt-1 block h-9 w-20 rounded-lg border border-[#D9C58F] bg-white px-2 text-sm text-center"
                  />
                </label>
              </>
            )}

            <button
              type="button"
              onClick={addCustomSubject}
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#111111] px-4 text-xs font-bold text-[#F2C230] hover:bg-[#2A2A25]"
            >
              <Plus size={14} /> বিষয় যোগ করুন
            </button>
          </div>
        </div>
      </section>

      {/* Step 3: Student Details, Excel/CSV/TSV Import OR Manual Entry */}
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-[#111111]">
              <Users size={17} className="text-[#8A6410]" />
              ধাপ ৩: শিক্ষার্থী ও নম্বর বসান বা Excel / CSV আপলোড করুন ({bn(rows.filter((r) => r.name.trim()).length)} জন লেখা হয়েছে)
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              আগে ভর্তি করা শিক্ষার্থীরা অটো আসবে; নতুন কেউ থাকলে সরাসরি লিখুন অথবা Excel/CSV আপলোড করুন (আইডি না দিলেও অটো তৈরি হবে, অনুপস্থিত হলে A)।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setShowExtraCols((v) => !v)}
              className="rounded-lg border border-[#C8961E] bg-[#FDF9EC] px-3 py-1.5 font-bold text-[#6B4E0E] hover:bg-[#F2DA94]"
            >
              {showExtraCols ? "পিতা ও মোবাইল ঘর লুকান" : "+ পিতা ও মোবাইল ঘর দেখান"}
            </button>
            <button
              type="button"
              onClick={() => addBlankRows(1)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#111111] px-3 py-1.5 font-bold text-[#F2C230] hover:bg-[#2A2A25]"
            >
              <Plus size={13} /> আরেকজন শিক্ষার্থী
            </button>
            <button
              type="button"
              onClick={() => addBlankRows(5)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#111111] bg-white px-3 py-1.5 font-bold hover:bg-[#FDF9EC]"
            >
              <Plus size={13} /> ৫টি সারি
            </button>
          </div>
        </div>

        {/* Excel / CSV / TSV Upload & Template Download Toolbar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C8961E] bg-[#FDF9EC] p-3">
          <div className="flex items-center gap-2 text-xs text-[#3B3320]">
            <FileSpreadsheet size={18} className="shrink-0 text-[#8A6410]" />
            <span>
              <b>Excel / CSV / TSV শিট দিয়ে এক ক্লিকে নম্বর বসান:</b> নমুনা নামিয়ে পূরণ করুন বা আপনার তৈরি ফাইল আপলোড করুন।
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              disabled={sheetBusy}
              onClick={() => downloadQuickSheet("xlsx")}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D9C58F] bg-white px-2.5 font-bold text-[#111111] hover:bg-[#F6EAC8] disabled:opacity-60"
            >
              <Download size={13} /> নমুনা .xlsx
            </button>
            <button
              type="button"
              disabled={sheetBusy}
              onClick={() => downloadQuickSheet("csv")}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D9C58F] bg-white px-2.5 font-bold text-[#111111] hover:bg-[#F6EAC8] disabled:opacity-60"
            >
              .csv
            </button>
            <button
              type="button"
              disabled={sheetBusy}
              onClick={() => downloadQuickSheet("tsv")}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D9C58F] bg-white px-2.5 font-bold text-[#111111] hover:bg-[#F6EAC8] disabled:opacity-60"
            >
              .tsv
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,.tsv"
              className="hidden"
              onChange={(e) => handleSheetUpload(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={sheetBusy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#111111] px-3.5 font-bold text-[#F2C230] hover:bg-[#2A2A25] disabled:opacity-60"
            >
              {sheetBusy ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
              {sheetBusy ? "পড়া হচ্ছে…" : "Excel / CSV / TSV আপলোড"}
            </button>
          </div>
        </div>

        {sheetNotice && (
          <p role="status" className="mt-2.5 rounded-xl border border-[#137333] bg-[#F2FBF5] px-3 py-2 text-xs font-bold text-[#137333]">
            ✓ {sheetNotice}
          </p>
        )}
        {err && <p role="alert" className="mt-2.5 rounded-xl border border-danger bg-[#FBEDED] p-3 text-sm font-bold text-danger">{err}</p>}

        <div className="mt-3 overflow-x-auto rounded-xl border border-[#D9C58F]">
          <table className="w-full border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#111111] text-[#F2C230]">
                <th rowSpan={hasSplitCols ? 2 : 1} className="w-20 border border-[#6B4E0E] px-2 py-2 text-center">রোল *</th>
                <th rowSpan={hasSplitCols ? 2 : 1} className="min-w-[165px] border border-[#6B4E0E] px-2 py-2 text-left">শিক্ষার্থীর নাম *</th>
                <th rowSpan={hasSplitCols ? 2 : 1} className="w-28 border border-[#6B4E0E] px-2 py-2 text-left">আইডি (ঐচ্ছিক)</th>
                {showExtraCols && (
                  <>
                    <th rowSpan={hasSplitCols ? 2 : 1} className="min-w-[130px] border border-[#6B4E0E] px-2 py-2 text-left">পিতার নাম</th>
                    <th rowSpan={hasSplitCols ? 2 : 1} className="w-32 border border-[#6B4E0E] px-2 py-2 text-left">মোবাইল</th>
                  </>
                )}
                {!hasSplitCols
                  ? cols.map((c) => (
                      <th key={c.key} className="min-w-[125px] border border-[#6B4E0E] px-1.5 py-1.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <span>{c.subjectName}</span>
                          <button
                            type="button"
                            onClick={() => splitColumnAddMcq(c.key)}
                            title="এই বিষয়ে CQ + MCQ আলাদা করুন"
                            className="rounded border border-[#C8961E]/60 px-1.5 py-0.5 text-[10px] font-bold text-[#F2C230] hover:bg-white/15"
                          >
                            + MCQ
                          </button>
                          {cols.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeColumn(c.key)}
                              title="কলাম সরান"
                              className="rounded px-1 text-[11px] text-[#FCA5A5] hover:bg-white/10"
                            >
                              ×
                            </button>
                          )}
                        </div>
                        <div className="mt-1 flex items-center justify-center gap-1 text-[10px] font-normal text-[#E3BC5C]">
                          <span>পূর্ণমান:</span>
                          <input
                            type="number"
                            min="1"
                            max="1000"
                            value={c.fullMarks}
                            onChange={(e) => {
                              const v = Number(e.target.value) || 100;
                              setCols((prev) => prev.map((x) => (x.key === c.key ? { ...x, fullMarks: v } : x)));
                            }}
                            className="h-5 w-12 rounded border border-[#C8961E]/50 bg-black/40 text-center font-bold text-[#F2C230]"
                          />
                        </div>
                      </th>
                    ))
                  : headerGroups.map((grp, gIdx) => {
                      const hasMcq = grp.cols.some((x) => x.kind === "mcq");
                      return (
                        <th key={`${grp.subjectName}-${gIdx}`} colSpan={grp.cols.length} className="border border-[#6B4E0E] px-2 py-1.5 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <span>{grp.subjectName}</span>
                            {!hasMcq && (
                              <button
                                type="button"
                                onClick={() => splitColumnAddMcq(grp.cols[0].key)}
                                title="MCQ যোগ করুন"
                                className="rounded border border-[#C8961E]/60 px-1.5 py-0.5 text-[10px] font-bold text-[#F2C230] hover:bg-white/15"
                              >
                                + MCQ
                              </button>
                            )}
                          </div>
                        </th>
                      );
                    })}
                <th rowSpan={hasSplitCols ? 2 : 1} className="border border-[#6B4E0E] px-2 py-2 text-center">মোট</th>
                <th rowSpan={hasSplitCols ? 2 : 1} className="w-10 border border-[#6B4E0E] px-1 py-2 text-center" />
              </tr>
              {hasSplitCols && (
                <tr className="bg-[#232018] text-[#F2C230]">
                  {cols.map((c) => (
                    <th key={c.key} className="min-w-[96px] border border-[#6B4E0E] px-1 py-1 text-center text-[11px]">
                      <div className="flex items-center justify-center gap-1">
                        <span>{KIND_BN[c.kind] ?? c.kind}</span>
                        {cols.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeColumn(c.key)}
                            title="কলাম সরান"
                            className="rounded px-1 text-[11px] text-[#FCA5A5] hover:bg-white/10"
                          >
                            ×
                          </button>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center justify-center gap-1 text-[10px] font-normal text-[#E3BC5C]">
                        <span>পূর্ণ:</span>
                        <input
                          type="number"
                          min="1"
                          max="1000"
                          value={c.fullMarks}
                          onChange={(e) => {
                            const v = Number(e.target.value) || 100;
                            setCols((prev) => prev.map((x) => (x.key === c.key ? { ...x, fullMarks: v } : x)));
                          }}
                          className="h-5 w-11 rounded border border-[#C8961E]/50 bg-black/40 text-center font-bold text-[#F2C230]"
                        />
                      </div>
                    </th>
                  ))}
                </tr>
              )}
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.uid} className="hover:bg-[#FDF9EC]">
                  <td className="border border-[#E8D49A] p-1 text-center">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={r.roll}
                      onChange={(e) => setRows((prev) => prev.map((x) => (x.uid === r.uid ? { ...x, roll: e.target.value } : x)))}
                      className="h-8 w-16 rounded border border-[#D9C58F] bg-white text-center font-bold"
                    />
                  </td>
                  <td className="border border-[#E8D49A] p-1">
                    <input
                      type="text"
                      value={r.name}
                      placeholder="নাম লিখুন…"
                      onChange={(e) => setRows((prev) => prev.map((x) => (x.uid === r.uid ? { ...x, name: e.target.value } : x)))}
                      className="h-8 w-full rounded border border-[#D9C58F] bg-white px-2 font-semibold"
                    />
                  </td>
                  <td className="border border-[#E8D49A] p-1">
                    <input
                      type="text"
                      value={r.studentCode}
                      placeholder="না দিলেও হবে"
                      onChange={(e) => setRows((prev) => prev.map((x) => (x.uid === r.uid ? { ...x, studentCode: e.target.value } : x)))}
                      className="h-8 w-full rounded border border-[#D9C58F] bg-white px-2 font-mono text-xs"
                    />
                  </td>
                  {showExtraCols && (
                    <>
                      <td className="border border-[#E8D49A] p-1">
                        <input
                          type="text"
                          value={r.fatherName}
                          placeholder="পিতার নাম"
                          onChange={(e) => setRows((prev) => prev.map((x) => (x.uid === r.uid ? { ...x, fatherName: e.target.value } : x)))}
                          className="h-8 w-full rounded border border-[#D9C58F] bg-white px-2 text-xs"
                        />
                      </td>
                      <td className="border border-[#E8D49A] p-1">
                        <input
                          type="text"
                          value={r.phone}
                          placeholder="01XXXXXXXXX"
                          onChange={(e) => setRows((prev) => prev.map((x) => (x.uid === r.uid ? { ...x, phone: e.target.value } : x)))}
                          className="h-8 w-full rounded border border-[#D9C58F] bg-white px-2 text-xs"
                        />
                      </td>
                    </>
                  )}
                  {cols.map((c) => (
                    <td key={c.key} className="border border-[#E8D49A] p-1 text-center">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={r.marks[c.key] ?? ""}
                        placeholder="—"
                        onChange={(e) => updateMark(r.uid, c.key, e.target.value)}
                        className="h-8 w-20 rounded border border-[#D9C58F] bg-white text-center font-bold"
                      />
                    </td>
                  ))}
                  <td className="border border-[#E8D49A] bg-[#FDF9EC] px-2 py-1 text-center font-extrabold text-[#111111]">
                    {bn(rowTotalMarks(r))}
                  </td>
                  <td className="border border-[#E8D49A] p-1 text-center">
                    <button
                      type="button"
                      onClick={() => removeRow(r.uid)}
                      title="সারি বাদ দিন"
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-red-50 hover:text-danger"
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {err && <p role="alert" className="mt-3 rounded-xl border border-danger bg-[#FBEDED] p-3 text-sm font-bold text-danger">{err}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(true)}
            className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#111111] px-6 text-sm font-extrabold text-[#F2C230] shadow hover:bg-[#2A2A25] disabled:opacity-60"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Rocket size={16} />}
            {saving ? "প্রকাশ হচ্ছে…" : "সংরক্ষণ ও সাথে সাথে ওয়েবসাইটে লাইভ প্রকাশ করুন"}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(false)}
            className="inline-flex h-12 items-center gap-2 rounded-xl border-2 border-[#C8961E] bg-[#FDF9EC] px-5 text-sm font-bold text-[#111111] hover:bg-[#F2DA94] disabled:opacity-60"
          >
            <Save size={15} /> খসড়া হিসেবে সংরক্ষণ করুন
          </button>
        </div>

        {savedOutcome && (
          <div role="status" className="mt-5 rounded-2xl border-2 border-[#137333] bg-[#F2FBF5] p-5 shadow-sm">
            <p className="flex items-center gap-2 text-lg font-extrabold text-[#137333]">
              <CheckCircle2 size={20} />
              {savedOutcome.published
                ? `${savedOutcome.examName} · ${savedOutcome.className}${savedOutcome.sectionName ? ` (শাখা ${savedOutcome.sectionName})` : ""} ওয়েবসাইটে লাইভ প্রকাশিত হয়েছে!`
                : `${savedOutcome.examName} · ${savedOutcome.className}${savedOutcome.sectionName ? ` (শাখা ${savedOutcome.sectionName})` : ""} খসড়া হিসেবে সংরক্ষিত হয়েছে!`}
            </p>
            <p className="mt-1 text-xs font-semibold text-[#2B2A25]">
              সংরক্ষিত শিক্ষার্থী: <b>{bn(savedOutcome.studentsSaved)} জন</b> · বিষয়: <b>{bn(savedOutcome.subjectsCount)}টি</b> · এন্ট্রিকৃত নম্বর:{" "}
              <b>{bn(savedOutcome.marksSaved)}টি</b>
            </p>

            {savedOutcome.topRankers.length > 0 && (
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {savedOutcome.topRankers.map((t) => (
                  <div key={t.roll} className="rounded-xl border border-[#C8961E] bg-white p-3 text-xs">
                    <p className="flex items-center gap-1 font-extrabold text-[#6B4E0E]">
                      <Award size={14} /> {ordinal(t.meritPosition)}
                    </p>
                    <p className="mt-0.5 text-sm font-extrabold text-[#111111]">{t.name}</p>
                    <p className="text-[#4A4535]">
                      রোল {bn(t.roll)} · আইডি {t.studentCode} · মোট {bn(t.totalMarks)} · GPA {t.gpa != null ? bn(t.gpa.toFixed(2)) : "—"}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-3">
              {savedOutcome.published && (
                <Link
                  href={`/results?exam=${savedOutcome.examId}&class=${savedOutcome.classId}${savedOutcome.sectionName ? `&section=${savedOutcome.rawSectionId}` : ""}#merit-board`}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#111111] px-4 text-xs font-bold text-[#F2C230] hover:bg-[#2A2A25]"
                >
                  <Globe size={14} /> ওয়েবসাইটে লাইভ রেজাল্ট দেখুন <ExternalLink size={12} />
                </Link>
              )}
              <Link
                href={`/staff/exams/${savedOutcome.examId}/marksheets?class=${savedOutcome.classId}`}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#C8961E] bg-white px-4 text-xs font-bold text-[#111111] hover:bg-[#F2DA94]"
              >
                <FileDown size={14} /> সব মার্কশিট PDF প্রিন্ট করুন
              </Link>
              <Link
                href={`/staff/exams/${savedOutcome.examId}/tabulation?class=${savedOutcome.classId}`}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#D9C58F] bg-white px-4 text-xs font-bold text-[#4A4535] hover:bg-[#FDF9EC]"
              >
                টেবুলেশন শিট দেখুন
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
