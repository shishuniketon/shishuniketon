"use client";

import { Bell, Calendar, FileDown, Paperclip, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { PublicEvent, PublicNotice } from "@/lib/supabase/public";

const CAT_LABELS: Record<Lang, Record<string, string>> = {
  bn: { all: "সব নোটিশ", general: "সাধারণ", exam: "পরীক্ষা", admission: "ভর্তি", holiday: "ছুটি", urgent: "জরুরি" },
  en: { all: "All Notices", general: "General", exam: "Exam", admission: "Admission", holiday: "Holiday", urgent: "Urgent" },
};

const CAT_STYLE: Record<string, string> = {
  urgent: "bg-[#FBEDED] text-danger border-danger/30",
  exam: "bg-[#FBE9B0] text-[#6B4E0E] border-[#D9B25A]",
  admission: "bg-[#111111] text-[#F2C230] border-[#111111]",
  holiday: "bg-[#EFEAD9] text-[#4A4535] border-[#D9C58F]",
  general: "bg-[#F6EAC8] text-[#6B4E0E] border-[#E8D49A]",
};

export function NoticesBoard({
  lang,
  notices,
  events,
  primaryPhone,
  rawPhone,
}: {
  lang: Lang;
  notices: PublicNotice[];
  events: PublicEvent[];
  primaryPhone?: string;
  rawPhone?: string;
}) {
  const bn = lang === "bn";
  const labels = CAT_LABELS[lang];
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");

  const presentCats = ["general", "exam", "admission", "holiday", "urgent"].filter((k) => notices.some((n) => n.category === k));
  const tabs = ["all", ...presentCats];

  const q = query.trim().toLowerCase();
  const filtered = notices.filter((n) => {
    if (category !== "all" && n.category !== category) return false;
    if (q && !`${n.title} ${n.body}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const fmtDate = (iso: string | null) =>
    iso ? new Date(iso).toLocaleDateString(bn ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";

  return (
    <div className="grid gap-8 lg:grid-cols-[1.65fr_1fr]">
      <div className="grid content-start gap-5">
        {notices.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8D49A] bg-[#FDF9EC] p-4 shadow-xs">
            <div className="flex flex-wrap gap-1.5">
              {tabs.map((k) => {
                const active = category === k;
                const count = k === "all" ? notices.length : notices.filter((n) => n.category === k).length;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setCategory(k)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${active ? "border-[#111111] bg-[#111111] text-[#F2C230]" : "border-[#D9B25A] bg-white text-[#3B3320] hover:bg-[#F6EAC8]"}`}
                  >
                    {labels[k] ?? k} ({count})
                  </button>
                );
              })}
            </div>
            <label className="relative block min-w-[13rem] flex-1 sm:flex-initial">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6B4E0E]" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={bn ? "নোটিশ খুঁজুন…" : "Search notices…"}
                aria-label={bn ? "নোটিশ খুঁজুন" : "Search notices"}
                className="h-10 w-full rounded-xl border border-[#D9C58F] bg-white pl-9 pr-3 text-sm text-[#111111] focus:border-[#C8961E] focus:outline-none"
              />
            </label>
          </div>
        )}

        {notices.length === 0 ? (
          <div className="rounded-2xl border border-[#D9B25A] bg-[#FDF9EC] p-7 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#111111] text-[#F2C230]">
                <Bell size={20} aria-hidden />
              </span>
              <div>
                <h2 className="text-xl font-extrabold text-[#111111]">
                  {bn ? "নতুন কোনো নোটিশ এখনো প্রকাশিত হয়নি" : "No published notices yet"}
                </h2>
                <p className="mt-1.5 text-sm leading-7 text-[#4A4535]">
                  {bn
                    ? "বিদ্যালয় প্রশাসন থেকে পরীক্ষা, ছুটি, ভর্তি বা জরুরি কোনো বিজ্ঞপ্তি প্রকাশ করলে সাথে সাথে এখানে দেখা যাবে এবং PDF ফাইল থাকলে ডাউনলোড করা যাবে।"
                    : "Official school notices, exam circulars and holiday announcements appear here with downloadable attachments once published."}
                </p>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/admissions" className="inline-flex h-10 items-center rounded-lg bg-[#111111] px-4 text-sm font-bold text-[#F2C230] hover:bg-[#2A2A2A]">
                {bn ? "অনলাইন ভর্তি তথ্য" : "Admissions"}
              </Link>
              <Link href="/results" className="inline-flex h-10 items-center rounded-lg border border-[#C8961E] bg-white px-4 text-sm font-bold text-[#6B4E0E] hover:bg-[#F6EAC8]">
                {bn ? "ডিজিটাল ফলাফল" : "Digital Results"}
              </Link>
              <Link href="/academics" className="inline-flex h-10 items-center rounded-lg border border-[#D9C58F] bg-white px-4 text-sm font-bold text-[#111111] hover:bg-[#F6EAC8]">
                {bn ? "রুটিন ও শিক্ষাক্রম" : "Academics & Routines"}
              </Link>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#E8D49A] bg-[#FDF9EC] p-6 text-center text-sm font-medium text-[#525C57]">
            {bn ? "এই ফিল্টার বা খোঁজের সাথে কোনো নোটিশ মেলেনি।" : "No notices matched your current filter."}
          </div>
        ) : (
          <ul className="grid gap-4">
            {filtered.map((n) => {
              const catLabel = labels[n.category] ?? n.category;
              const catCls = CAT_STYLE[n.category] ?? CAT_STYLE.general;
              const fileHref = n.file_path && (n.file_path.startsWith("https://") || n.file_path.startsWith("/")) ? n.file_path : null;
              return (
                <li key={n.id} className="rounded-2xl border border-[#E8D49A] bg-[#FDF9EC] p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex rounded-full border px-3 py-0.5 text-xs font-bold ${catCls}`}>{catLabel}</span>
                      {n.is_ticker && (
                        <span className="inline-flex rounded-full bg-[#111111] px-2.5 py-0.5 text-[11px] font-bold text-[#F2C230]">
                          {bn ? "গুরুত্বপূর্ণ" : "Highlighted"}
                        </span>
                      )}
                    </div>
                    {n.published_at && <time className="text-xs font-semibold text-[#6B4E0E]">{fmtDate(n.published_at)}</time>}
                  </div>
                  <h2 className="mt-2.5 text-xl font-extrabold text-[#111111]">{n.title}</h2>
                  {n.body && <p className="mt-2 whitespace-pre-line text-base leading-7 text-[#3B3A33]">{n.body}</p>}
                  {fileHref && (
                    <a
                      href={fileHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg border border-[#C8961E] bg-white px-4 text-xs font-bold text-[#6B4E0E] shadow-xs hover:bg-[#111111] hover:text-[#F2C230]"
                    >
                      <Paperclip size={14} aria-hidden />
                      {bn ? "সংযুক্ত ফাইল দেখুন / ডাউনলোড" : "View / Download Attachment"}
                      <FileDown size={14} aria-hidden />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <aside className="grid content-start gap-5">
        <div className="rounded-2xl border border-[#D9B25A] bg-[linear-gradient(160deg,#FDF9EC_0%,#F6E9C3_100%)] p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Calendar size={20} className="text-[#8A6410]" aria-hidden />
            <h2 className="text-xl font-extrabold text-[#111111]">{bn ? "আসন্ন অনুষ্ঠানসমূহ" : "Upcoming Events"}</h2>
          </div>
          {events.length === 0 ? (
            <p className="mt-3 text-sm leading-6 text-[#525C57]">
              {bn
                ? "আসন্ন কোনো বিশেষ অনুষ্ঠান বা বার্ষিক কর্মসূচি নির্ধারিত হলে এখানে তারিখসহ দেখা যাবে।"
                : "Upcoming school events and programs will appear here once scheduled."}
            </p>
          ) : (
            <ul className="mt-4 grid gap-3">
              {events.map((ev) => (
                <li key={ev.id} className="rounded-xl border border-[#E8D49A] bg-white p-3.5 text-sm shadow-xs">
                  <p className="text-xs font-bold text-[#8A6410]">{fmtDate(ev.starts_on)}</p>
                  <p className="mt-0.5 font-extrabold text-[#111111]">{ev.title}</p>
                  {ev.description && <p className="mt-1 text-xs leading-5 text-[#525C57]">{ev.description}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl bg-[#111111] p-6 text-white">
          <h3 className="text-lg font-extrabold text-[#F2C230]">{bn ? "অফিস ও জরুরি যোগাযোগ" : "School Office & Contact"}</h3>
          <p className="mt-2 text-sm leading-7 text-white/80">
            {bn
              ? "রবিবার থেকে বৃহস্পতিবার (সরকারি ছুটির দিন ব্যতীত) বিদ্যালয় অফিস খোলা থাকে। জরুরি প্রয়োজনে সরাসরি ফোনে যোগাযোগ করুন।"
              : "School office is open Sunday to Thursday (excluding public holidays). Call directly for urgent inquiries."}
          </p>
          {primaryPhone && (
            <a href={`tel:${rawPhone ?? primaryPhone}`} className="mt-4 inline-flex h-10 items-center rounded-lg bg-[#C8961E] px-4 text-sm font-bold text-[#111111] hover:bg-[#F2C230]">
              {primaryPhone}
            </a>
          )}
        </div>
      </aside>
    </div>
  );
}
