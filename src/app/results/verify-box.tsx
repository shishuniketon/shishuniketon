"use client";

import { QrCode } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Lang } from "@/lib/i18n";

/** Extracts a 48-char hex verification token from raw token text or a full /verify/<token> URL. */
export function VerifyTokenBox({ lang }: { lang: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [val, setVal] = useState("");
  const [err, setErr] = useState("");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const match = val.trim().match(/[a-f0-9]{48}/i);
    if (!match) {
      setErr(bn ? "সঠিক যাচাই কোড (৪৮ অক্ষরের টোকেন বা QR লিংক) দিন।" : "Please enter a valid 48-character token or verification URL.");
      return;
    }
    setErr("");
    router.push(`/verify/${match[0].toLowerCase()}`);
  }

  return (
    <form onSubmit={onSubmit} className="rounded-2xl border border-[#D9B25A] bg-white p-5 shadow-xs">
      <div className="flex items-center gap-2 text-base font-extrabold text-[#111111]">
        <QrCode size={18} className="text-[#8A6410]" aria-hidden />
        <span>{bn ? "মার্কশিট সত্যতা যাচাই" : "Verify Marksheet Authenticity"}</span>
      </div>
      <p className="mt-1 text-xs leading-5 text-[#525C57]">
        {bn ? "মার্কশিটের নিচের QR কোডের লিংক বা যাচাই টোকেন দিয়ে সত্যতা পরীক্ষা করুন।" : "Paste a QR verification link or token from a printed marksheet."}
      </p>
      <div className="mt-3 flex gap-2">
        <input
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder={bn ? "টোকেন বা /verify/… লিংক" : "Token or /verify/... URL"}
          className="h-10 min-w-0 flex-1 rounded-lg border border-[#D9C58F] bg-[#FDF9EC] px-3 text-xs font-medium text-[#111111] focus:border-[#C8961E] focus:outline-none"
        />
        <button type="submit" className="h-10 shrink-0 rounded-lg bg-[#C8961E] px-4 text-xs font-bold text-[#111111] hover:bg-[#A97A12]">
          {bn ? "যাচাই" : "Verify"}
        </button>
      </div>
      {err && <p className="mt-2 text-xs font-semibold text-danger">{err}</p>}
    </form>
  );
}
