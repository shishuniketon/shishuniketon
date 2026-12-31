"use client";

import { useActionState, useState } from "react";
import { applyAdmissionAction, checkAdmissionStatusAction, type ApplyState, type LookupState } from "./actions";

const STATUS_BN: Record<string, string> = {
  submitted: "আবেদন জমা হয়েছে (অপেক্ষমাণ)",
  under_review: "বিদ্যালয় যাচাই করছে",
  test: "ভর্তি পরীক্ষার জন্য নির্ধারিত",
  selected: "অভিনন্দন! ভর্তির জন্য নির্বাচিত",
  waitlisted: "অপেক্ষমাণ তালিকায় আছে",
  rejected: "অননুমোদিত",
  confirmed: "ভর্তি চূড়ান্ত সম্পন্ন ✓",
};

function DocUpload({ name, label }: { name: string; label: string }) {
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      const fd = new FormData();
      fd.set("file", file);
      const r = await fetch("/api/admissions/upload", { method: "POST", body: fd });
      const j = (await r.json()) as { path?: string; error?: string };
      if (!r.ok || !j.path) setErr(j.error || "আপলোড করা যায়নি");
      else setPath(j.path);
    } catch {
      setErr("ফাইল আপলোড করা যায়নি");
    }
    setBusy(false);
  }

  return (
    <label className="block text-sm font-semibold">
      {label}
      <input type="hidden" name={name} value={path} />
      <input type="file" accept="image/*,application/pdf" onChange={onPick} disabled={busy} className="mt-1 block w-full rounded-lg border border-[#D9C58F] bg-white p-2 text-xs" />
      {busy && <span className="text-xs text-[#6B4E0E]">আপলোড হচ্ছে…</span>}
      {path && <span className="text-xs font-bold text-[#8A6410]">সংযুক্ত হয়েছে ✓</span>}
      {err && <span className="text-xs text-danger">{err}</span>}
    </label>
  );
}

export function AdmissionInteractive({
  cycleId,
  cycleName,
  classes,
}: {
  cycleId: string | null;
  cycleName?: string;
  classes: { id: string; name: string }[];
}) {
  const [applyState, applyAction, applyBusy] = useActionState<ApplyState, FormData>(applyAdmissionAction, {});
  const [lookupState, lookupAction, lookupBusy] = useActionState<LookupState, FormData>(checkAdmissionStatusAction, {});

  const input = "mt-1 block h-11 w-full rounded-xl border border-[#D9C58F] bg-[#FDF9EC] px-3 text-sm font-medium focus:border-[#C8961E] focus:outline-none";

  return (
    <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
      {/* Online Application Form */}
      <div className="rounded-2xl border-2 border-[#C8961E] bg-white p-6 shadow-sm md:p-8">
        <h2 className="text-2xl font-extrabold text-[#111111]">অনলাইন ভর্তি আবেদন ফর্ম</h2>
        {!cycleId ? (
          <p className="mt-3 text-base text-[#4A4535]">বর্তমানে অনলাইন ভর্তি আবেদন বন্ধ আছে। নতুন সেশন চালু হলে এখানেই ফর্ম পূরণ করা যাবে অথবা বিদ্যালয়ের অফিসে যোগাযোগ করুন।</p>
        ) : applyState.applicationNo ? (
          <div className="mt-4 rounded-xl border-2 border-[#C8961E] bg-[#FDF9EC] p-5">
            <p className="text-xl font-extrabold text-[#111111]">আবেদন সফলভাবে জমা হয়েছে ✓</p>
            <p className="mt-2 text-base">
              আপনার আবেদন নম্বর: <strong className="rounded bg-[#111111] px-3 py-1 text-[#F2C230]">{applyState.applicationNo}</strong>
            </p>
            <p className="mt-2 text-sm text-[#4A4535]">এই নম্বরটি সংরক্ষণ করে রাখুন। ডান পাশের বক্সে এই নম্বর দিয়ে যেকোনো সময় আবেদনের অবস্থা জানতে পারবেন।</p>
            {applyState.isDuplicate && (
              <p className="mt-2 text-xs font-bold text-danger">সতর্কতা: এই জন্ম নিবন্ধন নম্বর দিয়ে আগেও আবেদন দেখা গেছে — অফিস থেকে যাচাই করা হবে।</p>
            )}
          </div>
        ) : (
          <form action={applyAction} className="mt-5 grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="cycleId" value={cycleId} />
            <p className="text-xs font-bold text-[#6B4E0E] sm:col-span-2">চলমান সেশন: {cycleName}</p>
            <label className="text-sm font-bold">
              কোন শ্রেণিতে ভর্তি? *
              <select name="classId" required className={input}>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-bold">
              লিঙ্গ
              <select name="gender" className={input}>
                <option value="Boy">ছাত্র</option>
                <option value="Girl">ছাত্রী</option>
              </select>
            </label>
            <label className="text-sm font-bold">শিক্ষার্থীর নাম (English) *<input name="studentName" required placeholder="Rafi Hossain" className={input} /></label>
            <label className="text-sm font-bold">শিক্ষার্থীর নাম (বাংলা)<input name="studentNameBn" placeholder="রাফি হোসেন" className={input} /></label>
            <label className="text-sm font-bold">জন্ম তারিখ<input name="dob" type="date" className={input} /></label>
            <label className="text-sm font-bold">জন্ম নিবন্ধন নম্বর<input name="birthRegNo" className={input} /></label>
            <label className="text-sm font-bold">পিতার নাম<input name="fatherName" className={input} /></label>
            <label className="text-sm font-bold">মাতার নাম<input name="motherName" className={input} /></label>
            <label className="text-sm font-bold">মোবাইল নম্বর *<input name="phone" required placeholder="01XXXXXXXXX" className={input} /></label>
            <label className="text-sm font-bold">WhatsApp নম্বর (ভিন্ন হলে)<input name="whatsapp" placeholder="01XXXXXXXXX" className={input} /></label>
            <label className="text-sm font-bold">ইমেইল (ঐচ্ছিক)<input name="email" type="email" className={input} /></label>
            <label className="text-sm font-bold">পূর্বের বিদ্যালয় (যদি থাকে)<input name="previousSchool" className={input} /></label>
            <label className="text-sm font-bold sm:col-span-2">বর্তমান ঠিকানা<input name="address" className={input} /></label>
            <DocUpload name="photoPath" label="শিক্ষার্থীর ছবি (ঐচ্ছিক)" />
            <DocUpload name="birthCertPath" label="জন্ম নিবন্ধন সনদের কপি (ঐচ্ছিক)" />

            {applyState.error && <p role="alert" className="text-sm font-bold text-danger sm:col-span-2">{applyState.error}</p>}
            <button disabled={applyBusy} className="h-12 rounded-lg bg-[#111111] px-6 text-base font-bold text-[#F2C230] hover:bg-[#2B2A25] disabled:opacity-60 sm:col-span-2">
              {applyBusy ? "আবেদন পাঠানো হচ্ছে…" : "আবেদন জমা দিন"}
            </button>
          </form>
        )}
      </div>

      {/* Application Status Check */}
      <div className="self-start rounded-2xl border border-[#D9B25A] bg-[linear-gradient(160deg,#FDF9EC_0%,#F6E9C3_100%)] p-6 shadow-sm">
        <h2 className="text-xl font-extrabold text-[#111111]">আবেদনের বর্তমান অবস্থা দেখুন</h2>
        <p className="mt-1 text-sm text-[#4A4535]">আবেদন জমা দেওয়ার পর পাওয়া নম্বরটি (যেমন <code>TSN-2026-0001</code>) নিচে দিন।</p>
        <form action={lookupAction} className="mt-4 grid gap-3">
          <input name="query" required placeholder="TSN-2026-0001" className="h-11 rounded-xl border border-[#D9C58F] bg-white px-3 text-sm font-bold" />
          <button disabled={lookupBusy} className="h-11 rounded-lg bg-[#C8961E] font-bold text-[#111111] hover:bg-[#A97A12]">
            {lookupBusy ? "খোঁজা হচ্ছে…" : "অবস্থা দেখুন"}
          </button>
        </form>
        {lookupState.error && <p className="mt-3 text-sm font-bold text-danger">{lookupState.error}</p>}
        {lookupState.result && (
          <div className="mt-4 rounded-xl border border-[#C8961E] bg-white p-4 text-sm">
            <p className="font-extrabold text-[#111111]">{lookupState.result.name}</p>
            <p className="text-xs text-muted">{lookupState.result.cycleName} · {lookupState.result.className}</p>
            <p className="mt-2 font-bold text-[#6B4E0E]">{STATUS_BN[lookupState.result.status] ?? lookupState.result.status}</p>
          </div>
        )}
      </div>
    </div>
  );
}
