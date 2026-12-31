"use client";

import { useState } from "react";
import { cancelUploadAction, commitUploadAction } from "@/app/staff/actions";

interface Issue { code: string; severity: "error" | "warning"; row?: number; col?: number; message: string }
interface Missing { enrollmentId: string; subjectId: string; roll: number; name: string; section: string; subjectName: string; kinds: string[] }
interface Result {
  uploadId: string | null;
  status: "rejected" | "needs_decision" | "confirmed";
  issues: Issue[];
  missing: Missing[];
  stats: { rows: number; entered: number; absent: number; missing: number; ignored: number };
  error?: string;
}

export function UploadPanel({ examId, sectionId, className }: { examId: string; sectionId: string; className: string }) {
  const [res, setRes] = useState<Result | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setRes(null);
    const fd = new FormData(e.currentTarget);
    fd.set("section", sectionId);
    try {
      const r = await fetch(`/staff/exams/${examId}/upload`, { method: "POST", body: fd });
      const j = (await r.json()) as Result;
      if (j.error) setMsg({ error: j.error });
      else setRes(j);
    } catch {
      setMsg({ error: "আপলোড করা যায়নি। ইন্টারনেট সংযোগ দেখুন।" });
    }
    setBusy(false);
  }

  async function decide(keep: boolean) {
    if (!res?.uploadId) return;
    setBusy(true);
    const r = await commitUploadAction(res.uploadId, keep);
    setMsg(r);
    if (r.ok) setRes(null);
    setBusy(false);
  }
  async function cancel() {
    if (!res?.uploadId) return;
    setBusy(true);
    setMsg(await cancelUploadAction(res.uploadId));
    setRes(null);
    setBusy(false);
  }

  const errors = res?.issues.filter((i) => i.severity === "error") ?? [];
  const warns = res?.issues.filter((i) => i.severity === "warning" && i.code !== "W_MISSING") ?? [];

  return (
    <div className="grid gap-3">
      <form onSubmit={upload} className="flex flex-wrap items-center gap-3">
        <input type="file" name="file" accept=".xlsx,.csv,.tsv" required className="block" />
        <button disabled={busy} className="h-10 rounded-lg bg-brand px-4 font-bold text-[#111111] disabled:opacity-60">{busy ? "অপেক্ষা করুন…" : "আপলোড ও যাচাই"}</button>
      </form>
      <p className="text-xs text-[#6B5A2C]">সমর্থিত ফরম্যাট: Excel (.xlsx), .csv, অথবা .tsv — ডাউনলোড করা ফাইলে সরাসরি নম্বর লিখে এখানে আপলোড করুন।</p>
      {msg?.error && <p role="alert" className="text-danger">{msg.error}</p>}
      {msg?.ok && <p role="status" className="text-[#8A6410]">{msg.ok}</p>}

      {res?.status === "rejected" && (
        <div className="border-2 border-danger bg-[#FDF9EC] p-3" role="alert">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-danger">ফাইলে ভুল আছে। কিছুই সংরক্ষিত হয়নি।</p>
            {res.uploadId && (
              <div className="flex flex-wrap gap-1.5">
                {(["xlsx", "csv", "tsv"] as const).map((fmt) => (
                  <a
                    key={fmt}
                    href={`/staff/exams/${examId}/errors?upload=${res.uploadId}&format=${fmt}`}
                    className="rounded-lg border border-danger bg-white px-2.5 py-1 text-xs font-bold text-danger hover:bg-red-50"
                  >
                    ভুলের তালিকা (.{fmt})
                  </a>
                ))}
              </div>
            )}
          </div>
          <ul className="mt-2 list-disc pl-5 text-sm">{errors.slice(0, 100).map((i, n) => <li key={n}>{i.message}</li>)}</ul>
          {errors.length > 100 && <p className="text-sm text-muted">আরও {errors.length - 100}টি ভুল আছে।</p>}
        </div>
      )}

      {res?.status === "needs_decision" && (
        <div className="border-2 border-accent bg-[#FDF9EC] p-3">
          <p className="font-semibold">নম্বর দেওয়া হয়নি: {res.missing.length}টি</p>
          <ul className="mt-2 text-sm">
            {res.missing.map((m) => (
              <li key={m.enrollmentId + m.subjectId}>রোল {m.roll} · {m.name} · {className}, শাখা {m.section}: {m.subjectName}, {m.kinds.join(" & ")} নম্বর নেই</li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-3">
            <button disabled={busy} onClick={() => decide(true)} className="h-10 rounded-lg bg-brand px-4 font-bold text-[#111111]">নম্বর ছাড়াই সংরক্ষণ (Keep Missing)</button>
            <button disabled={busy} onClick={cancel} className="h-10 border border-ink px-4 font-semibold">বাতিল ও সংশোধন (Cancel)</button>
            <a href={`/staff/exams/${examId}/grid?section=${sectionId}`} className="inline-flex h-10 items-center rounded-lg border border-[#C8961E] bg-white px-4 text-sm font-bold hover:bg-[#F2DA94]">
              অনলাইন টেবিলে নম্বর বসান →
            </a>
          </div>
          <p className="mt-2 text-xs text-muted">Keep Missing: অন্য সব নম্বর সংরক্ষিত হবে, এই শিক্ষার্থীদের ফলাফল “অসম্পূর্ণ” থাকবে এবং কে নিশ্চিত করেছে তা রেকর্ড হবে।</p>
        </div>
      )}

      {res?.status === "confirmed" && (
        <div className="border-2 border-brand bg-[#FDF9EC] p-3">
          <p className="font-semibold text-[#8A6410]">ফাইল সঠিক।</p>
          <p className="text-sm">নম্বর: {res.stats.entered} · অনুপস্থিত: {res.stats.absent} · উপেক্ষিত সারি: {res.stats.ignored}</p>
          <button disabled={busy} onClick={() => decide(false)} className="mt-2 h-10 rounded-lg bg-brand px-4 font-bold text-[#111111]">নিশ্চিত করে সংরক্ষণ করুন</button>
        </div>
      )}
      {warns.length > 0 && <ul className="list-disc pl-5 text-sm text-muted">{warns.map((i, n) => <li key={n}>{i.message}</li>)}</ul>}
    </div>
  );
}
