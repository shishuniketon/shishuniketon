export const instant = false;

import Link from "next/link";
import { ActionForm, Field, inputCls } from "@/components/action-form";
import { StatusPill } from "@/components/result-ui";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole, STAFF_ROLES } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { addSessionAction, createExamAction } from "../actions";

export const metadata = { title: "পরীক্ষা ও ফলাফল" };

const FULL_MARKS = [10, 15, 20, 25, 30, 40, 50, 60, 70, 75, 80, 100];
const TYPES = ["Class Test", "Unit/Term", "Half-Yearly", "Annual", "Pre-Test/Test", "Model Test", "Admission Test", "Custom"];

export default async function ExamsPage() {
  const s = await requireRole(STAFF_ROLES);
  const admin = ADMIN_ROLES.includes(s.role);
  const db = supabaseAdmin();
  const [{ data: exams }, { data: classes }, { data: sessions }, { data: subjectRows }] = await Promise.all([
    db.from("exams").select("id, name, name_bn, exam_type, status, created_at").order("created_at", { ascending: false }),
    db.from("classes").select("id, name, name_bn").eq("is_active", true).order("display_order"),
    db.from("academic_sessions").select("id, name, is_current"),
    db.from("subjects").select("class_id").eq("is_active", true),
  ]);
  const withSubjects = new Set((subjectRows ?? []).map((x) => x.class_id as string));
  const noSubjects = (classes ?? []).filter((c) => !withSubjects.has(c.id));

  return (
    <main className="grid max-w-5xl gap-8">
      <PageHeader
        title="পরীক্ষা ও ফলাফল ব্যবস্থাপনা"
        subtitle="নতুন পরীক্ষা তৈরি করুন, শিক্ষকরা নম্বর এন্ট্রি করুন (অনলাইন টেবিল বা Excel দিয়ে) এবং ফলাফল যাচাই করে প্রকাশ করুন।"
        steps={
          admin
            ? [
                "১. নিচের ফর্ম থেকে পরীক্ষার নাম, সাল, পূর্ণমান ও শ্রেণি বেছে ‘পরীক্ষা তৈরি করুন’ চাপুন।",
                "২. পরীক্ষার পাশে ‘ব্যবস্থাপনা’ বাটনে গিয়ে ‘নম্বর সংগ্রহ শুরু করুন’ চাপুন।",
                "৩. শিক্ষকরা ‘নম্বর এন্ট্রি’ থেকে নম্বর দিলে ‘অনুমোদন ও ফলাফল গণনা’ এবং শেষে ‘ফলাফল প্রকাশ করুন’ চাপুন।",
              ]
            : ["যে পরীক্ষায় ‘নম্বর সংগ্রহ’ চলছে তার পাশে ‘নম্বর এন্ট্রি’ বা ‘অনলাইন টেবিল’ বোতামে চাপ দিয়ে নম্বর বসান।"]
        }
        backHref="/staff"
        actions={
          <Link
            href="/staff/exams/quick"
            className="rounded-lg bg-[#111111] px-4 py-2 text-sm font-extrabold text-[#F2C230] shadow-sm hover:bg-[#2B2A25]"
          >
            🚀 দ্রুত রেজাল্ট এন্ট্রি ও লাইভ প্রকাশ →
          </Link>
        }
      />

      {admin && (
        <section className={panelCard}>
          <h2 className="text-base font-extrabold">দ্রুত নতুন শিক্ষাবর্ষ যোগ করুন</h2>
          <ActionForm action={addSessionAction} submit="সাল যোগ করুন" className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <Field label="নতুন সাল (যেমন 2027 বা 2026-27)"><input name="name" required maxLength={20} placeholder="2027" className={inputCls} /></Field>
            <label className="pb-2 text-sm font-semibold"><input type="checkbox" name="isCurrent" /> চলতি সাল হিসেবে সেট করুন</label>
          </ActionForm>
        </section>
      )}

      {admin && (
        <section className={panelCard}>
          <h2 className="text-lg font-extrabold">নতুন পরীক্ষা তৈরি করুন</h2>
          <ActionForm action={createExamAction} submit="পরীক্ষা তৈরি করুন" className="mt-3 grid gap-3 md:grid-cols-2">
            <Field label="পরীক্ষার নাম (English) *"><input name="name" required placeholder="Half-Yearly Exam 2026" className={inputCls} /></Field>
            <Field label="বাংলা নাম"><input name="nameBn" placeholder="অর্ধবার্ষিক পরীক্ষা ২০২৬" className={inputCls} /></Field>
            <Field label="পরীক্ষার ধরন">
              <input name="examType" required list="exam-types" placeholder="যেমন অর্ধবার্ষিক, বার্ষিক, ক্লাস টেস্ট" className={inputCls} />
              <datalist id="exam-types">{TYPES.map((t) => <option key={t} value={t} />)}</datalist>
            </Field>
            <Field label="শিক্ষাবর্ষ (সাল)">
              <input name="sessionName" required list="session-names" defaultValue={sessions?.find((x) => x.is_current)?.name} placeholder="2026" className={inputCls} />
              <datalist id="session-names">{sessions?.map((x) => <option key={x.id} value={x.name} />)}</datalist>
            </Field>
            <Field label="প্রতিটি বিষয়ের পূর্ণমান (ফাঁকা রাখলে বিষয়ের নিজস্ব পূর্ণমান)">
              <input name="totalMarks" type="number" min="1" max="1000" step="1" list="full-marks" placeholder="যেমন ১০০ বা ২০ (ঐচ্ছিক)" className={inputCls} />
              <datalist id="full-marks">{FULL_MARKS.map((m) => <option key={m} value={m} />)}</datalist>
            </Field>
            <Field label="পাসের শতকরা হার (%)"><input name="passPercent" type="number" min="0" max="100" step="0.5" defaultValue={33} required className={inputCls} /></Field>
            <Field label="পাস গণনার নিয়ম">
              <select name="passMode" className={inputCls}>
                <option value="total">মোট নম্বরে পাস (MCQ + CQ মিলে পাস হলেই পাস — সাধারণ নিয়ম)</option>
                <option value="per_component">প্রতিটি অংশে আলাদা পাস (MCQ ও CQ দুটোতেই আলাদা পাস)</option>
              </select>
            </Field>
            <Field label="চূড়ান্ত ফলাফলে ওজন (%) (ঐচ্ছিক)"><input name="weight" type="number" min="0" max="100" placeholder="যেমন ৪০ (বার্ষিক ফলাফলের জন্য)" className={inputCls} /></Field>
            <Field label="শুরুর তারিখ (ঐচ্ছিক)"><input name="startDate" type="date" className={inputCls} /></Field>
            <Field label="শেষের তারিখ (ঐচ্ছিক)"><input name="endDate" type="date" className={inputCls} /></Field>
            <label className="self-end text-sm font-semibold"><input type="checkbox" name="allowDecimal" className="mr-1.5" /> দশমিক নম্বর (যেমন ৭.৫) অনুমোদিত</label>
            <label className="self-end text-sm font-semibold text-[#6B4E0E]"><input type="checkbox" name="openImmediately" defaultChecked className="mr-1.5 accent-[#C8961E]" /> পরীক্ষা তৈরির সাথে সাথেই নম্বর তোলা চালু করুন</label>
            {noSubjects.length > 0 && (
              <p className="rounded-lg border border-[#D9B25A] bg-[#FBE9B0] p-3 text-sm md:col-span-2">
                যে শ্রেণির পাশে &ldquo;বিষয় নেই&rdquo; লেখা, আগে <Link href="/staff/setup/subjects" className="font-bold underline">বিষয় পেজ</Link> থেকে সেই শ্রেণির বিষয় যোগ করুন।
              </p>
            )}
            <fieldset className="md:col-span-2">
              <legend className="text-sm font-bold">কোন কোন শ্রেণির পরীক্ষা? (টিক দিন)</legend>
              <div className="mt-2 flex flex-wrap gap-3">
                {classes?.map((c) => (
                  <label key={c.id} className={`rounded-lg border border-[#E8D49A] bg-white px-3 py-1.5 text-sm font-semibold ${withSubjects.has(c.id) ? "" : "opacity-60"}`}>
                    <input type="checkbox" name="classIds" value={c.id} className="mr-1.5" />
                    {c.name_bn || c.name}
                    {!withSubjects.has(c.id) && " (বিষয় নেই)"}
                  </label>
                ))}
              </div>
            </fieldset>
          </ActionForm>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-extrabold">সব পরীক্ষার তালিকা ({exams?.length ?? 0})</h2>
        <ul className="grid gap-3">
          {exams?.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9B25A] bg-[linear-gradient(160deg,#FDF9EC_0%,#F6E9C3_100%)] p-4 shadow-sm">
              <span>
                <strong className="text-base">{e.name_bn || e.name}</strong>
                <span className="mt-0.5 block text-sm text-muted">{e.exam_type}</span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <StatusPill status={e.status} />
                {(e.status === "mark_collection" || admin) && (
                  <Link href={`/staff/exams/${e.id}/grid`} className="rounded-lg border border-[#C8961E] bg-white px-3 py-1.5 text-sm font-bold hover:bg-[#F2DA94]">এক টেবিলে নম্বর দিন</Link>
                )}
                <Link href={`/staff/exams/${e.id}/entry`} className="rounded-lg border border-[#C8961E] px-3 py-1.5 text-sm font-bold hover:bg-[#C8961E]">Excel / বিষয়ভিত্তিক</Link>
                {admin && <Link href={`/staff/exams/${e.id}`} className="rounded-lg bg-[#111111] px-3.5 py-1.5 text-sm font-bold text-[#F2C230] hover:bg-[#2B2A25]">ব্যবস্থাপনা →</Link>}
              </span>
            </li>
          ))}
          {exams?.length === 0 && <li className="rounded-xl border border-dashed border-[#D9B25A] p-6 text-center text-muted">এখনো কোনো পরীক্ষা নেই। উপরের ফর্ম থেকে প্রথম পরীক্ষা তৈরি করুন।</li>}
        </ul>
      </section>
    </main>
  );
}
