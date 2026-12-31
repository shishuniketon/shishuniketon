"use client";

import { CheckCircle2, KeyRound, Printer } from "lucide-react";
import type { AdmissionReceipt } from "@/lib/auth/admission-slip";

const bn = (v: number | string) => String(v).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

export function AdmissionReceiptBanner({ receipt }: { receipt: AdmissionReceipt }) {
  return (
    <div
      role="status"
      className="mt-3 rounded-2xl border-2 border-[#C8961E] bg-[linear-gradient(160deg,#FFFDF5_0%,#FDF3D1_100%)] p-4 text-sm shadow-sm sm:col-span-2"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-base font-extrabold text-[#111111]">
            <CheckCircle2 size={18} className="shrink-0 text-[#137333]" />
            ভর্তি সম্পন্ন হয়েছে — {receipt.studentName}
          </p>
          <p className="mt-1 text-xs font-semibold text-[#4A4535]">
            শিক্ষাবর্ষ: <b>{bn(receipt.sessionName)}</b> · {receipt.className} ({receipt.sectionName}) · রোল নম্বর: <b>{bn(receipt.roll)}</b> · শিক্ষার্থী আইডি: <b>{receipt.studentCode}</b>
          </p>
        </div>
        <a
          href={receipt.admissionUrl}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#111111] px-4 text-xs font-bold text-[#F2C230] shadow-sm transition-colors hover:bg-[#2A2A2A]"
        >
          <Printer size={15} /> ভর্তি ফর্ম ও লগইন স্লিপ প্রিন্ট / PDF →
        </a>
      </div>

      {(receipt.studentLogin || receipt.guardianLogin) && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {receipt.studentLogin && (
            <div className="rounded-xl border border-[#D9B25A] bg-white p-3 text-xs">
              <p className="flex items-center gap-1.5 font-extrabold text-[#6B4E0E]">
                <KeyRound size={13} /> শিক্ষার্থী লগইন (Student Portal)
              </p>
              <p className="mt-1">
                লগইন আইডি: <code className="rounded bg-[#FDF9EC] px-1.5 py-0.5 font-bold text-[#111111]">{receipt.studentLogin.loginId}</code>
              </p>
              {receipt.studentLogin.password && (
                <p className="mt-0.5">
                  পাসওয়ার্ড: <code className="rounded bg-[#FBE9B0] px-1.5 py-0.5 font-extrabold text-[#111111]">{receipt.studentLogin.password}</code>
                </p>
              )}
            </div>
          )}

          {receipt.guardianLogin && (
            <div className="rounded-xl border border-[#D9B25A] bg-white p-3 text-xs">
              <p className="flex items-center gap-1.5 font-extrabold text-[#6B4E0E]">
                <KeyRound size={13} /> অভিভাবক লগইন (Parent Portal)
              </p>
              <p className="mt-1">
                লগইন আইডি: <code className="rounded bg-[#FDF9EC] px-1.5 py-0.5 font-bold text-[#111111]">{receipt.guardianLogin.loginId}</code>
              </p>
              {receipt.guardianLogin.password ? (
                <p className="mt-0.5">
                  পাসওয়ার্ড: <code className="rounded bg-[#FBE9B0] px-1.5 py-0.5 font-extrabold text-[#111111]">{receipt.guardianLogin.password}</code>
                </p>
              ) : receipt.guardianLogin.alreadyActive ? (
                <p className="mt-0.5 font-semibold text-[#137333]">পূর্বের পোর্টাল পাসওয়ার্ড সক্রিয় আছে (সব সন্তান এক লগইনেই দেখা যাবে ✓)</p>
              ) : receipt.guardianLogin.note ? (
                <p className="mt-0.5 text-muted">{receipt.guardianLogin.note}</p>
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
