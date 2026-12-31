"use client";

import { Eye, EyeOff, KeyRound, Loader2, RefreshCw } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { issueSlipCredentialsAction } from "@/app/staff/super-actions";
import { decodeAdmissionCreds, encodeAdmissionCreds, type AdmissionCredentialsPayload } from "@/lib/auth/admission-slip";

function subscribeHash(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}
const getHashSnapshot = () => window.location.hash;
const getServerHashSnapshot = () => "";

export function AdmissionSlipClient({
  studentId,
  studentCode,
  studentHasLogin,
  guardianId,
  guardianLoginId,
  guardianHasLogin,
  loginUrl,
  qrSvg,
}: {
  studentId: string;
  studentCode: string;
  studentHasLogin: boolean;
  guardianId: string | null;
  guardianLoginId: string | null;
  guardianHasLogin: boolean;
  loginUrl: string;
  qrSvg: string;
}) {
  const hashStr = useSyncExternalStore(subscribeHash, getHashSnapshot, getServerHashSnapshot);
  const [manualCreds, setManualCreds] = useState<AdmissionCredentialsPayload | null>(null);
  const creds: AdmissionCredentialsPayload = manualCreds ?? decodeAdmissionCreds(hashStr) ?? {};

  const [showPass, setShowPass] = useState(true);
  const [busy, setBusy] = useState<"both" | "student" | "guardian" | null>(null);
  const [err, setErr] = useState("");
  const [stuActive, setStuActive] = useState(studentHasLogin);
  const [guarActive, setGuarActive] = useState(guardianHasLogin);

  async function generateCreds(mode: "both" | "student" | "guardian") {
    setBusy(mode);
    setErr("");
    try {
      const res = await issueSlipCredentialsAction({ studentId, guardianId, mode });
      if (res.error) {
        setErr(res.error);
      } else if (res.creds) {
        const next: AdmissionCredentialsPayload = { ...creds, ...res.creds };
        setManualCreds(next);
        setShowPass(true);
        if (res.creds.sl) setStuActive(true);
        if (res.creds.gl) setGuarActive(true);
        window.history.replaceState(null, "", `#creds=${encodeURIComponent(encodeAdmissionCreds(next))}`);
      }
    } catch {
      setErr("পাসওয়ার্ড তৈরি করা যায়নি। আবার চেষ্টা করুন।");
    }
    setBusy(null);
  }

  const displayStudentId = creds.sl || studentCode;
  const displayGuardianId = creds.gl || guardianLoginId;

  return (
    <section className="relative mt-3 break-inside-avoid rounded-lg border-2 border-[#111111] bg-[#FFFDF7] p-3">
      {/* Admin helper bar (hidden on print/PDF) */}
      <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D9B25A] bg-[#FBE9B0]/60 px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <KeyRound size={14} className="text-[#6B4E0E]" />
          <span className="font-bold text-[#111111]">
            {creds.sp || creds.gp
              ? "অস্থায়ী পাসওয়ার্ড ফর্মে যুক্ত আছে — প্রিন্ট / Save as PDF করতে পারেন।"
              : "প্রিন্টের আগে স্লিপে সরাসরি নতুন পাসওয়ার্ড বসাতে চাইলে ক্লিক করুন:"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => generateCreds(guardianId && guardianLoginId ? "both" : "student")}
            className="inline-flex items-center gap-1 rounded bg-[#111111] px-2.5 py-1 font-bold text-[#F2C230] hover:bg-[#2A2A2A] disabled:opacity-60"
          >
            {busy === "both" ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
            উভয়ের নতুন পাসওয়ার্ড বসান
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => generateCreds("student")}
            className="rounded border border-[#C8961E] bg-white px-2 py-1 font-bold text-[#111111] hover:bg-[#FDF9EC] disabled:opacity-60"
          >
            {busy === "student" ? "তৈরি হচ্ছে…" : "শিক্ষার্থী পাসওয়ার্ড"}
          </button>
          {guardianId && guardianLoginId && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => generateCreds("guardian")}
              className="rounded border border-[#C8961E] bg-white px-2 py-1 font-bold text-[#111111] hover:bg-[#FDF9EC] disabled:opacity-60"
            >
              {busy === "guardian" ? "তৈরি হচ্ছে…" : "অভিভাবক পাসওয়ার্ড"}
            </button>
          )}
          {(creds.sp || creds.gp) && (
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              className="inline-flex items-center gap-1 rounded border border-[#D9C58F] bg-white px-2 py-1 font-semibold text-[#4A4535]"
              title={showPass ? "পাসওয়ার্ড লুকান" : "পাসওয়ার্ড দেখান"}
            >
              {showPass ? <EyeOff size={12} /> : <Eye size={12} />}
            </button>
          )}
        </div>
        {err && <p className="w-full font-bold text-danger">{err}</p>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9B25A] pb-1.5">
            <h2 className="text-[13px] font-extrabold text-[#111111]">
              অনলাইন পোর্টাল লগইন তথ্য (Student & Guardian Portal Access)
            </h2>
            <span className="text-[11px] font-bold text-[#6B4E0E]">
              ওয়েবসাইট: <span className="underline">{loginUrl}</span>
            </span>
          </div>

          <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
            {/* Student Account */}
            <div className="rounded border border-[#C8961E] bg-white p-2 text-[11.5px]">
              <p className="font-extrabold text-[#111111]">শিক্ষার্থী পোর্টাল (Student Login)</p>
              <div className="mt-1 grid gap-0.5">
                <p>
                  লগইন আইডি:{" "}
                  <strong className="rounded bg-[#FDF9EC] px-1.5 py-0.5 font-mono text-[12px] text-[#111111]">
                    {displayStudentId}
                  </strong>
                </p>
                <p>
                  পাসওয়ার্ড:{" "}
                  {creds.sp ? (
                    <strong className="rounded bg-[#FBE9B0] px-1.5 py-0.5 font-mono text-[12px] text-[#111111]">
                      {showPass ? creds.sp : "••••••••"}
                    </strong>
                  ) : stuActive ? (
                    <span className="font-semibold text-[#4A4535]">সক্রিয় (আগে নির্ধারিত / অফিসে রিসেটযোগ্য)</span>
                  ) : (
                    <span className="text-[#6B4E0E]">এখনো তৈরি হয়নি</span>
                  )}
                </p>
              </div>
            </div>

            {/* Guardian Account */}
            <div className="rounded border border-[#C8961E] bg-white p-2 text-[11.5px]">
              <p className="font-extrabold text-[#111111]">অভিভাবক পোর্টাল (Parent / Guardian Login)</p>
              <div className="mt-1 grid gap-0.5">
                <p>
                  লগইন আইডি:{" "}
                  <strong className="rounded bg-[#FDF9EC] px-1.5 py-0.5 font-mono text-[12px] text-[#111111]">
                    {displayGuardianId || "মোবাইল নম্বর প্রযোজ্য নয়"}
                  </strong>
                </p>
                <p>
                  পাসওয়ার্ড:{" "}
                  {creds.gp ? (
                    <strong className="rounded bg-[#FBE9B0] px-1.5 py-0.5 font-mono text-[12px] text-[#111111]">
                      {showPass ? creds.gp : "••••••••"}
                    </strong>
                  ) : creds.ga || guarActive ? (
                    <span className="font-semibold text-[#137333]">সক্রিয় (পূর্বের পাসওয়ার্ডে সব সন্তান দেখা যাবে)</span>
                  ) : (
                    <span className="text-[#6B4E0E]">{guardianLoginId ? "এখনো তৈরি হয়নি" : "মোবাইল নম্বর যুক্ত করুন"}</span>
                  )}
                </p>
              </div>
            </div>
          </div>

          <p className="mt-1.5 text-[10.5px] leading-snug text-[#4A4535]">
            * লগইন করে শিক্ষার্থীর ফলাফল ও মার্কশিট, দৈনিক উপস্থিতি, ক্লাস-পরীক্ষার রুটিন এবং বেতন/ফি বিবরণী দেখা যাবে। নিরাপত্তার জন্য প্রথমবার লগইনের পর পাসওয়ার্ড পরিবর্তন করে নিন।
          </p>
        </div>

        {/* Portal QR code */}
        <div className="shrink-0 text-center">
          <div className="inline-block rounded border border-[#C8961E] bg-white p-1" dangerouslySetInnerHTML={{ __html: qrSvg }} />
          <p className="mt-0.5 text-[9.5px] font-bold text-[#4A4535]">স্ক্যান করে লগইন করুন</p>
        </div>
      </div>
    </section>
  );
}
