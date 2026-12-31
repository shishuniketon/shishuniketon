"use client";

import { AlertTriangle, KeyRound, Link2, Search, UserPlus, Users } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { inputCls } from "@/components/action-form";
import { AdmissionReceiptBanner } from "@/components/staff/admission-receipt-banner";
import { MediaUploadField } from "@/components/staff/image-upload";
import type { GuardianSearchResult } from "@/lib/services/guardians";
import { addSingleStudentAction } from "../../super-actions";

interface Opt {
  id: string;
  label: string;
}

const bn = (v: number | string) => String(v).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

export function StudentCreateForm({
  sessions,
  currentSessionId,
  sections,
  groups,
  nextRolls,
}: {
  sessions: { id: string; name: string }[];
  currentSessionId: string;
  sections: Opt[];
  groups: Opt[];
  nextRolls?: Record<string, number>;
}) {
  const [state, action, pending] = useActionState(addSingleStudentAction, {});
  const defaultSection = sections[0]?.id ?? "";
  const [sectionId, setSectionId] = useState(defaultSection);
  const [manualRoll, setManualRoll] = useState<string | null>(null);

  const [guardianName, setGuardianName] = useState("");
  const [father, setFather] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [samePermanent, setSamePermanent] = useState(true);
  const [presentAddr, setPresentAddr] = useState("");

  const [lookupQ, setLookupQ] = useState("");
  const [matches, setMatches] = useState<GuardianSearchResult[]>([]);
  const [picked, setPicked] = useState<GuardianSearchResult | null>(null);
  const [linkToExisting, setLinkToExisting] = useState(true);
  const [searching, setSearching] = useState(false);

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
  const baseNextRoll = nextRolls?.[sectionId] ?? 1;
  const roll = manualRoll ?? String(state.admission?.roll ? Math.max(baseNextRoll, state.admission.roll + 1) : baseNextRoll);

  // Sync suggested roll when user switches section
  function handleSectionChange(nextSecId: string) {
    setSectionId(nextSecId);
    setManualRoll(null);
  }

  // Auto-detect when typing phone number (6+ digits) or after adding a student so sibling count refreshes.
  useEffect(() => {
    const digits = phone.replace(/[^\d০-৯]/g, "");
    if (digits.length < 6) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/staff/guardian-lookup?phone=${encodeURIComponent(phone.trim())}`);
        if (!cancelled && res.ok) {
          const data = (await res.json()) as { matches: GuardianSearchResult[] };
          setMatches(data.matches);
          if (data.matches.length > 0) {
            setPicked(data.matches[0]);
            setLinkToExisting(true);
          } else {
            setPicked(null);
          }
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 280);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phone, state.ok]);

  // Search by parent name or mobile in picker
  useEffect(() => {
    const q = lookupQ.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/staff/guardian-lookup?q=${encodeURIComponent(q)}`);
        if (!cancelled && res.ok) {
          const data = (await res.json()) as { matches: GuardianSearchResult[] };
          setMatches(data.matches);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 280);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [lookupQ]);

  function handlePhoneChange(nextPhone: string) {
    setPhone(nextPhone);
    const digits = nextPhone.replace(/[^\d০-৯]/g, "");
    if (digits.length < 6) {
      if (!lookupQ.trim()) setMatches([]);
      if (picked && picked.phone && !picked.phone.includes(digits)) setPicked(null);
    }
  }

  function handleLookupChange(nextQ: string) {
    setLookupQ(nextQ);
    if (nextQ.trim().length < 2 && phone.replace(/[^\d০-৯]/g, "").length < 6) {
      setMatches([]);
    }
  }

  function selectGuardian(g: GuardianSearchResult) {
    setPicked(g);
    setLinkToExisting(true);
    if (!guardianName.trim()) setGuardianName(g.name);
    if (!father.trim() && g.name !== "অভিভাবক") setFather(g.name);
    if (g.phone) setPhone(g.phone);
    if (g.whatsapp) setWhatsapp(g.whatsapp);
    if (g.email) setEmail(g.email);
  }

  const sectionCard = "rounded-xl border border-[#E8D49A] bg-white p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <form action={action} className="mt-4 grid gap-5">
      <input type="hidden" name="existingGuardianId" value={picked && linkToExisting ? picked.id : ""} />
      <input type="hidden" name="linkToExisting" value={linkToExisting ? "true" : "false"} />

      {/* Quick Sibling / Existing Guardian Search */}
      <div className="rounded-xl border border-[#D9B25A] bg-[#FDF9EC] p-3.5">
        <label className="block text-xs font-extrabold text-[#6B4E0E]">
          ভাই-বোন আগে থেকেই স্কুলে পড়ে? আগের অভিভাবকের সাথে লিংক করুন (ঐচ্ছিক খোঁজ)
          <div className="relative mt-1.5">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8A6410]" aria-hidden />
            <input
              type="search"
              value={lookupQ}
              onChange={(e) => handleLookupChange(e.target.value)}
              placeholder="অভিভাবকের নাম বা মোবাইল নম্বর লিখে খুঁজুন…"
              className="h-10 w-full rounded-lg border border-[#D9C58F] bg-white pl-8 pr-3 text-sm"
            />
          </div>
        </label>
        {searching && <p className="mt-1.5 text-xs text-muted">খোঁজা হচ্ছে…</p>}
        {matches.length > 0 && !picked && (
          <ul className="mt-2 grid gap-1.5">
            {matches.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E8D49A] bg-white p-2.5 text-xs">
                <div>
                  <p className="font-extrabold text-[#111111]">
                    {g.name} {g.phone ? `· ${g.phone}` : ""}{" "}
                    <span className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${g.hasLogin ? "bg-[#E6F4EA] text-[#137333]" : "bg-[#EFEAD9] text-[#6B4E0E]"}`}>
                      {g.hasLogin ? "লগইন সক্রিয়" : "লগইন নেই"}
                    </span>
                  </p>
                  <p className="text-muted">সন্তান ({bn(g.children.length)} জন): {g.children.map((c) => `${c.nameBn || c.name} (রোল ${bn(c.current?.roll ?? "—")})`).join(", ")}</p>
                </div>
                <button
                  type="button"
                  onClick={() => selectGuardian(g)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#111111] px-3 py-1.5 font-bold text-[#F2C230] hover:bg-[#2A2A2A]"
                >
                  <Link2 size={13} /> লিংক করুন
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {picked && (
        <div className="rounded-xl border-2 border-[#C8961E] bg-[#FFFBEB] p-3.5 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-extrabold text-[#111111]">
                <AlertTriangle size={16} className="text-[#C8961E]" />
                অভিভাবক আগে থেকেই আছেন: {picked.name}
              </p>
              <p className="mt-0.5 text-[#4A4535]">
                মোবাইল: <b>{picked.phone || "—"}</b> ·{" "}
                {picked.hasLogin ? (
                  <span className="font-bold text-[#137333]">পোর্টাল লগইন চালু আছে ✓</span>
                ) : (
                  <span className="font-semibold text-[#6B4E0E]">এখনো লগইন তৈরি হয়নি</span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPicked(null);
                setLookupQ("");
              }}
              className="rounded border border-[#D9B25A] bg-white px-2.5 py-1 font-bold text-[#4A4535] hover:bg-[#FDF9EC]"
            >
              সরিয়ে দিন
            </button>
          </div>

          {picked.children.length > 0 && (
            <div className="mt-2.5 rounded-lg border border-[#E8D49A] bg-white p-2.5">
              <p className="flex items-center gap-1 font-extrabold text-[#6B4E0E]">
                <Users size={13} /> এই অভিভাবকের যুক্ত সন্তান ({bn(picked.children.length)} জন):
              </p>
              <ul className="mt-1.5 grid gap-1.5">
                {picked.children.map((ch) => (
                  <li key={ch.studentId} className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#FDF9EC] px-2.5 py-1.5">
                    <span>
                      <b>{ch.nameBn || ch.name}</b> ({ch.studentCode}) ·{" "}
                      {ch.current ? `${ch.current.sessionName} · ${ch.current.className} (${ch.current.sectionName}) · রোল ${bn(ch.current.roll)}` : "ভর্তি তথ্য নেই"}
                    </span>
                    {ch.dueByYear.length > 0 ? (
                      <span className="rounded bg-[#FBEDED] px-2 py-0.5 font-bold text-danger">
                        বকেয়া: {ch.dueByYear.map((y) => `${y.sessionName}: ${bn(y.dueAmount)}৳`).join(", ")}
                      </span>
                    ) : (
                      <span className="rounded bg-[#E6F4EA] px-2 py-0.5 font-bold text-[#137333]">বকেয়া নেই ✓</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <label className="mt-2.5 flex cursor-pointer items-center gap-2 font-bold text-[#111111]">
            <input type="checkbox" checked={linkToExisting} onChange={(e) => setLinkToExisting(e.target.checked)} className="h-4 w-4 accent-[#C8961E]" />
            <span>এই বিদ্যমান অভিভাবকের সাথেই নতুন শিক্ষার্থীকে লিংক করুন (একই লগইনে সকল সন্তান দেখাবে)</span>
          </label>
        </div>
      )}

      {/* 1. Academic / Class & Roll Info */}
      <fieldset className={sectionCard}>
        <legend className="px-1.5 text-sm font-extrabold text-[#6B4E0E]">১. শ্রেণি, শিক্ষাবর্ষ ও রোল নম্বর</legend>
        <label className="block text-sm font-semibold">
          ভর্তির শিক্ষাবর্ষ (সাল) *
          <select name="sessionId" defaultValue={currentSessionId} required className={inputCls}>
            {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          শ্রেণি ও শাখা *
          <select
            name="sectionId"
            required
            value={sectionId}
            onChange={(e) => handleSectionChange(e.target.value)}
            className={inputCls}
          >
            {sections.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          শ্রেণি রোল নম্বর *
          <input
            name="roll"
            type="number"
            min="1"
            required
            value={roll}
            onChange={(e) => {
              setManualRoll(e.target.value);
            }}
            className={inputCls}
          />
          <span className="mt-0.5 block text-[11px] font-normal text-muted">স্বয়ংক্রিয় পরবর্তী রোল বসানো আছে — চাইলে পরিবর্তন করুন।</span>
        </label>
        <label className="block text-sm font-semibold">
          বিভাগ (৯ম–১০ম, ঐচ্ছিক)
          <select name="groupId" className={inputCls}>
            <option value="">নেই</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          ভর্তির তারিখ
          <input name="admissionDate" type="date" defaultValue={today} className={inputCls} />
        </label>
      </fieldset>

      {/* 2. Student Personal Details & Photo */}
      <fieldset className={sectionCard}>
        <legend className="px-1.5 text-sm font-extrabold text-[#6B4E0E]">২. শিক্ষার্থীর ব্যক্তিগত তথ্য ও ছবি</legend>
        <label className="block text-sm font-semibold">
          শিক্ষার্থীর নাম (English) *
          <input name="name" required placeholder="Rafi Hossain" className={inputCls} />
        </label>
        <label className="block text-sm font-semibold">
          শিক্ষার্থীর বাংলা নাম
          <input name="nameBn" placeholder="রাফি হোসেন" className={inputCls} />
        </label>
        <label className="block text-sm font-semibold">
          লিঙ্গ
          <select name="gender" defaultValue="Boy" className={inputCls}>
            <option value="Boy">ছাত্র (Boy)</option>
            <option value="Girl">ছাত্রী (Girl)</option>
          </select>
        </label>
        <label className="block text-sm font-semibold">
          জন্ম তারিখ
          <input name="dob" type="date" className={inputCls} />
        </label>
        <label className="block text-sm font-semibold">
          জন্ম নিবন্ধন নম্বর
          <input name="birthRegNo" placeholder="১৭ ডিজিট জন্ম নিবন্ধন" className={inputCls} />
        </label>
        <label className="block text-sm font-semibold">
          রক্তের গ্রুপ
          <select name="bloodGroup" defaultValue="" className={inputCls}>
            <option value="">নির্বাচন করুন</option>
            {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => (
              <option key={bg} value={bg}>{bg}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          ধর্ম
          <select name="religion" defaultValue="ইসলাম" className={inputCls}>
            <option value="ইসলাম">ইসলাম</option>
            <option value="হিন্দু">হিন্দু</option>
            <option value="খ্রিস্টান">খ্রিস্টান</option>
            <option value="বৌদ্ধ">বৌদ্ধ</option>
            <option value="অন্যান্য">অন্যান্য</option>
          </select>
        </label>
        <label className="block text-sm font-semibold">
          জাতীয়তা
          <input name="nationality" defaultValue="বাংলাদেশি" className={inputCls} />
        </label>
        <div className="sm:col-span-2 lg:col-span-3">
          <MediaUploadField
            name="photoPath"
            label="শিক্ষার্থীর ছবি (পাসপোর্ট সাইজ, ঐচ্ছিক)"
            folder="students"
            hint="ভর্তি ফর্ম ও প্রবেশপত্রে শিক্ষার্থীর ছবি প্রিন্ট হবে।"
          />
        </div>
      </fieldset>

      {/* 3. Parents & Guardian Information */}
      <fieldset className={sectionCard}>
        <legend className="px-1.5 text-sm font-extrabold text-[#6B4E0E]">৩. পিতা-মাতা ও অভিভাবকের তথ্য</legend>
        <label className="block text-sm font-semibold">
          পিতার নাম
          <input name="father" value={father} onChange={(e) => setFather(e.target.value)} placeholder="আব্দুল করিম" className={inputCls} />
        </label>
        <label className="block text-sm font-semibold">
          পিতার মোবাইল
          <input name="fatherPhone" placeholder="01XXXXXXXXX" className={inputCls} />
        </label>
        <label className="block text-sm font-semibold">
          পিতার পেশা
          <input name="fatherOccupation" placeholder="ব্যবসা / চাকরি / কৃষি" className={inputCls} />
        </label>

        <label className="block text-sm font-semibold">
          মাতার নাম
          <input name="mother" placeholder="ফাতেমা বেগম" className={inputCls} />
        </label>
        <label className="block text-sm font-semibold">
          মাতার মোবাইল
          <input name="motherPhone" placeholder="01XXXXXXXXX" className={inputCls} />
        </label>
        <label className="block text-sm font-semibold">
          মাতার পেশা
          <input name="motherOccupation" placeholder="গৃহিণী / চাকরি" className={inputCls} />
        </label>

        <label className="block text-sm font-semibold">
          অভিভাবকের নাম (পিতা/মাতা ভিন্ন হলে)
          <input name="guardianName" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} placeholder="খালি রাখলে পিতার নাম নেবে" className={inputCls} />
        </label>
        <label className="block text-sm font-semibold">
          অভিভাবকের সাথে সম্পর্ক
          <select name="guardianRelation" defaultValue="father" className={inputCls}>
            <option value="father">পিতা</option>
            <option value="mother">মাতা</option>
            <option value="brother">ভাই</option>
            <option value="sister">বোন</option>
            <option value="uncle">চাচা / মামা</option>
            <option value="guardian">অভিভাবক (অন্যান্য)</option>
          </select>
        </label>
        <label className="block text-sm font-semibold">
          অভিভাবকের মোবাইল (লগইন আইডি) *
          <input name="phone" value={phone} onChange={(e) => handlePhoneChange(e.target.value)} required placeholder="01XXXXXXXXX" className={inputCls} />
        </label>
        <label className="block text-sm font-semibold">
          WhatsApp নম্বর (ভিন্ন হলে)
          <input name="whatsapp" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="01XXXXXXXXX" className={inputCls} />
        </label>
        <label className="block text-sm font-semibold">
          অভিভাবক ইমেইল (ঐচ্ছিক)
          <input name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="parent@email.com" className={inputCls} />
        </label>
      </fieldset>

      {/* 4. Address & Previous School */}
      <fieldset className={sectionCard}>
        <legend className="px-1.5 text-sm font-extrabold text-[#6B4E0E]">৪. ঠিকানা ও পূর্ববর্তী শিক্ষা তথ্য</legend>
        <label className="block text-sm font-semibold sm:col-span-2">
          বর্তমান ঠিকানা
          <input
            name="address"
            value={presentAddr}
            onChange={(e) => setPresentAddr(e.target.value)}
            placeholder="গ্রাম/মহল্লা, ডাকঘর, উপজেলা, জেলা"
            className={inputCls}
          />
        </label>
        <label className="block text-sm font-semibold">
          পূর্বের বিদ্যালয়ের নাম (যদি থাকে)
          <input name="previousSchool" placeholder="পূর্ববর্তী স্কুল" className={inputCls} />
        </label>
        <div className="sm:col-span-2">
          <label className="block text-sm font-semibold">
            স্থায়ী ঠিকানা
            <input
              name="permanentAddress"
              value={samePermanent ? presentAddr : undefined}
              disabled={samePermanent}
              placeholder="স্থায়ী ঠিকানা"
              className={`${inputCls} disabled:opacity-60`}
            />
          </label>
          <label className="mt-1 inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#4A4535]">
            <input
              type="checkbox"
              name="samePermanent"
              checked={samePermanent}
              onChange={(e) => setSamePermanent(e.target.checked)}
              className="accent-[#C8961E]"
            />
            বর্তমান ঠিকানার মতো একই
          </label>
        </div>
        <label className="block text-sm font-semibold">
          পূর্বের শ্রেণি / TC নম্বর
          <input name="previousClass" placeholder="যেমন: ৫ম শ্রেণি" className={inputCls} />
        </label>
        <label className="block text-sm font-semibold sm:col-span-2 lg:col-span-3">
          বিশেষ নোট / মন্তব্য (ঐচ্ছিক)
          <input name="admissionRemarks" placeholder="প্রয়োজনে শারীরিক, ছাড়পত্র বা বৃত্তি সংক্রান্ত তথ্য লিখুন" className={inputCls} />
        </label>
      </fieldset>

      {/* 5. Automatic Portal Login Generation Options */}
      <div className="rounded-xl border border-[#D9B25A] bg-[#FDF9EC] p-4">
        <p className="flex items-center gap-2 text-sm font-extrabold text-[#111111]">
          <KeyRound size={16} className="text-[#8A6410]" /> ৫. পোর্টাল লগইন আইডি ও পাসওয়ার্ড তৈরি
        </p>
        <div className="mt-2.5 grid gap-2 text-xs font-semibold text-[#2B2A25] sm:grid-cols-2">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" name="createStudentLogin" defaultChecked className="h-4 w-4 accent-[#C8961E]" />
            <span>শিক্ষার্থী লগইন তৈরি করুন (শিক্ষার্থী আইডি ও অস্থায়ী পাসওয়ার্ড ফর্মে দেখাবে)</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" name="createGuardianLogin" defaultChecked className="h-4 w-4 accent-[#C8961E]" />
            <span>অভিভাবক লগইন তৈরি করুন (মোবাইল নম্বর আইডি ও অস্থায়ী পাসওয়ার্ড)</span>
          </label>
          {picked?.hasLogin && (
            <label className="flex cursor-pointer items-center gap-2 text-[#6B4E0E] sm:col-span-2">
              <input type="checkbox" name="resetExistingGuardianPassword" className="h-4 w-4 accent-[#C8961E]" />
              <span>বিদ্যমান অভিভাবকের জন্য নতুন পাসওয়ার্ড রিসেট করে প্রিন্ট স্লিপে দেখান (না দিলে আগের পাসওয়ার্ড বহাল থাকবে)</span>
            </label>
          )}
        </div>
      </div>

      {state.error && (
        <p role="alert" className="rounded-lg border border-danger bg-[#FBEDED] p-3 text-sm font-semibold text-danger">
          {state.error}
        </p>
      )}
      {state.admission && <AdmissionReceiptBanner receipt={state.admission} />}

      <div className="flex flex-wrap items-center gap-3">
        <button
          disabled={pending}
          className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#111111] px-7 text-sm font-bold text-[#F2C230] shadow-sm hover:bg-[#2A2A2A] disabled:opacity-60"
        >
          <UserPlus size={17} />
          {pending ? "ভর্তি সংরক্ষণ ও লগইন তৈরি হচ্ছে…" : "ভর্তি সম্পন্ন করুন ও ভর্তি ফর্ম (PDF) তৈরি করুন"}
        </button>
      </div>
    </form>
  );
}
