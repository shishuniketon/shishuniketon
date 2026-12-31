"use client";

import { Check, Copy, ImagePlus, Loader2, Upload } from "lucide-react";
import { useState } from "react";

/** Lets a beginner upload a photo/PDF directly from their computer or phone, or optionally paste a link. */
export function MediaUploadField({
  name,
  label,
  defaultValue = "",
  folder = "cms",
  accept = "image/png,image/jpeg,image/webp",
  hint,
  allowPdf = false,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  folder?: string;
  accept?: string;
  hint?: string;
  allowPdf?: boolean;
}) {
  const [url, setUrl] = useState(defaultValue);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [showLink, setShowLink] = useState(false);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("folder", folder);
      const r = await fetch("/api/staff/upload", { method: "POST", body: fd });
      const j = (await r.json()) as { url?: string; error?: string };
      if (!r.ok || !j.url) setErr(j.error || "আপলোড করা যায়নি।");
      else setUrl(j.url);
    } catch {
      setErr("ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।");
    }
    setBusy(false);
  }

  const isPdf = url.toLowerCase().endsWith(".pdf");

  return (
    <div className="grid gap-2 rounded-xl border border-[#E8D49A] bg-[#FDF9EC] p-3 text-sm">
      <input type="hidden" name={name} value={url} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-[#111111]">{label}</span>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-bold text-[#F2C230] hover:bg-[#2B2A25]">
            {busy ? <Loader2 size={14} className="animate-spin" /> : allowPdf ? <Upload size={14} /> : <ImagePlus size={14} />}
            {busy ? "আপলোড হচ্ছে…" : "ফাইল বাছুন"}
            <input type="file" accept={allowPdf ? `${accept},application/pdf` : accept} onChange={onPick} disabled={busy} className="sr-only" />
          </label>
          <button type="button" onClick={() => setShowLink((v) => !v)} className="text-xs font-semibold text-[#6B4E0E] underline">
            {showLink ? "লিংক লুকান" : "অথবা লিংক দিন"}
          </button>
          {url && (
            <button type="button" onClick={() => setUrl("")} className="text-xs font-semibold text-danger underline">
              সরান
            </button>
          )}
        </div>
      </div>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      {showLink && (
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://..."
          className="h-9 w-full rounded-lg border border-[#D9C58F] bg-white px-2 text-xs"
        />
      )}
      {err && <p className="text-xs font-semibold text-danger">{err}</p>}
      {url && !isPdf && (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" className="h-16 w-24 rounded-lg border border-[#D9B25A] bg-white object-contain p-1" />
          <span className="truncate text-xs text-[#6B4E0E]">ছবি যুক্ত হয়েছে ✓</span>
        </div>
      )}
      {url && isPdf && <p className="text-xs font-semibold text-[#6B4E0E]">সংযুক্ত ফাইল: PDF যুক্ত হয়েছে ✓</p>}
    </div>
  );
}

export function CopyButton({ value, label = "কপি করুন" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // ignore
        }
      }}
      className="inline-flex items-center gap-1 rounded-lg border border-[#C8961E] bg-white px-2.5 py-1 text-xs font-bold text-[#111111] hover:bg-[#F2DA94]"
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
      {copied ? "কপি হয়েছে" : label}
    </button>
  );
}
