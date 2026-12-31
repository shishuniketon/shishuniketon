export const instant = false;

import Link from "next/link";
import { ActionForm, Field, inputCls } from "@/components/action-form";
import { PageHeader, panelCard, QuickTip } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { addSubject, deactivateSubjectAction } from "../../actions";
import { addSubjectToExamAction, reactivateSubjectAction, seedSubjectsAction, updateSubjectAction } from "../../super-actions";

export const metadata = { title: "বিষয় ও পূর্ণমান" };

const KINDS = [
  ["mcq", "MCQ (বহুনির্বাচনী)"],
  ["cq", "CQ (সৃজনশীল)"],
  ["practical", "ব্যবহারিক"],
  ["viva", "মৌখিক"],
  ["total", "শুধু মোট নম্বর"],
] as const;

export default async function SubjectsPage() {
  await requireRole(ADMIN_ROLES);
  const db = supabaseAdmin();
  const [{ data: classes }, { data: groups }, { data: subjects }, { data: openExams }] = await Promise.all([
    db.from("classes").select("id, name, name_bn").eq("is_active", true).order("display_order"),
    db.from("groups").select("id, name, name_bn").eq("is_active", true),
    db.from("subjects").select("id, name, name_bn, code, class_id, group_id, is_optional, is_active, display_order, subject_components ( kind, default_full_marks, is_active )").order("display_order"),
    db.from("exams").select("id, name, name_bn, status").in("status", ["draft", "mark_collection"]).order("created_at", { ascending: false }),
  ]);

  return (
    <main className="grid max-w-5xl gap-8">
      <PageHeader
        title="বিষয় ও পূর্ণমান সেটআপ"
        subtitle="প্রতিটি শ্রেণিতে কী কী বিষয় থাকবে এবং কত নম্বরের পরীক্ষা হবে তা ঠিক করুন। নতুন বিষয় যোগ করলে Excel টেমপ্লেটেও নতুন কলাম যুক্ত হয়ে যাবে।"
        steps={[
          "দ্রুত শুরু করতে নিচের ‘১ ক্লিকে প্রস্তাবিত বিষয় যোগ করুন’ বক্স থেকে শ্রেণি বেছে বোতামে চাপ দিন।",
          "যদি আলাদা বিষয় যোগ করতে চান: শ্রেণি, নাম লিখুন এবং পূর্ণমানের ঘরে শুধু যে অংশ প্রযোজ্য সেখানে নম্বর বসান (যেমন শুধু মোট নম্বর ১০০, অথবা MCQ ৩০ + CQ ৭০)।",
          "পুরনো ফলাফল নষ্ট না করতে কোনো বিষয় মুছে ফেলা হয় না—শুধু ‘নিষ্ক্রিয়’ করা যায় এবং প্রয়োজনে আবার ‘সক্রিয়’ করা যায়।",
        ]}
        backHref="/staff"
        actions={<Link href="/staff/setup/students" className="rounded-lg border border-[#C8961E] bg-white px-4 py-2 text-sm font-bold hover:bg-[#F2DA94]">পরবর্তী: শিক্ষার্থী যোগ →</Link>}
      />

      <QuickTip title="সবচেয়ে সহজ: ১ ক্লিকে শ্রেণির মূল বিষয়গুলো যোগ করুন">
        একটি একটি করে না লিখে শ্রেণি বেছে নিচের বোতামে চাপ দিলে বাংলা, ইংরেজি, গণিত, বিজ্ঞান ইত্যাদি সাধারণ বিষয়গুলো নিজেই তৈরি হয়ে যাবে (পরে ইচ্ছামতো বদলাতে পারবেন)।
        <ActionForm action={seedSubjectsAction} submit="প্রস্তাবিত বিষয়গুলো ১ ক্লিকে যোগ করুন" className="mt-3 flex flex-wrap items-end gap-3">
          <Field label="কোন শ্রেণির জন্য?">
            <select name="classId" required className={inputCls}>
              {classes?.map((c) => <option key={c.id} value={c.id}>{c.name_bn || c.name}</option>)}
            </select>
          </Field>
        </ActionForm>
      </QuickTip>

      <section className={panelCard}>
        <h2 className="text-lg font-extrabold">নিজে নতুন বিষয় যোগ করুন</h2>
        <ActionForm action={addSubject} submit="বিষয় যোগ করুন" className="mt-3 grid gap-3 md:grid-cols-2">
          <Field label="শ্রেণি">
            <select name="classId" required className={inputCls}>{classes?.map((c) => <option key={c.id} value={c.id}>{c.name_bn || c.name}</option>)}</select>
          </Field>
          <Field label="বিভাগ (শুধু ৯ম–১০ম শ্রেণির বিজ্ঞান/মানবিক/ব্যবসায়)">
            <select name="groupId" className={inputCls}><option value="">সবার জন্য (সাধারণ বিষয়)</option>{groups?.map((g) => <option key={g.id} value={g.id}>{g.name_bn || g.name}</option>)}</select>
          </Field>
          <Field label="বিষয়ের নাম (English)"><input name="name" required placeholder="Bangla 1st Paper" className={inputCls} /></Field>
          <Field label="বিষয়ের নাম (বাংলা)"><input name="nameBn" placeholder="বাংলা ১ম পত্র" className={inputCls} /></Field>
          <Field label="বিষয় কোড (ঐচ্ছিক)"><input name="code" placeholder="101" className={inputCls} /></Field>
          <Field label="তালিকায় ক্রম (১, ২, ৩…)"><input name="order" type="number" defaultValue={1} className={inputCls} /></Field>
          <fieldset className="rounded-xl border border-[#E8D49A] bg-white p-3 md:col-span-2">
            <legend className="px-1 text-sm font-bold">নম্বর বিভাজন (যে অংশগুলো পরীক্ষায় থাকবে শুধু সেখানে পূর্ণমান লিখুন)</legend>
            <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-5">
              {KINDS.map(([k, label]) => (
                <Field key={k} label={label}><input name={`c_${k}`} type="number" min="1" step="0.5" placeholder="যেমন ৩০" className={inputCls} /></Field>
              ))}
            </div>
          </fieldset>
          <label className="text-sm font-semibold md:col-span-2"><input type="checkbox" name="isOptional" /> এটি ঐচ্ছিক / ৪র্থ বিষয় (৯ম–১০ম)</label>
        </ActionForm>
      </section>

      {openExams && openExams.length > 0 && subjects && subjects.some((s) => s.is_active) && (
        <section className={panelCard}>
          <h2 className="text-base font-extrabold">চলমান পরীক্ষায় নতুন বিষয় যুক্ত করুন</h2>
          <p className="mt-1 text-xs text-muted">যদি পরীক্ষা শুরু হওয়ার পর কোনো নতুন বিষয় তৈরি করে থাকেন, এখান থেকে ওই পরীক্ষায় যোগ করে নিন।</p>
          <ActionForm action={addSubjectToExamAction} submit="পরীক্ষায় যোগ করুন" className="mt-3 flex flex-wrap items-end gap-3">
            <Field label="চলমান পরীক্ষা">
              <select name="examId" required className={inputCls}>
                {openExams.map((e) => <option key={e.id} value={e.id}>{e.name_bn || e.name}</option>)}
              </select>
            </Field>
            <Field label="বিষয়">
              <select name="subjectId" required className={inputCls}>
                {subjects.filter((s) => s.is_active).map((s) => (
                  <option key={s.id} value={s.id}>{classes?.find((c) => c.id === s.class_id)?.name_bn} · {s.name_bn || s.name}</option>
                ))}
              </select>
            </Field>
          </ActionForm>
        </section>
      )}

      <section className={panelCard}>
        <h2 className="mb-3 text-lg font-extrabold">সকল বিষয়ের তালিকা ({subjects?.length ?? 0})</h2>
        <div className="grid gap-3">
          {subjects?.map((s) => {
            const comps = (s.subject_components as { kind: string; default_full_marks: number; is_active?: boolean }[]).filter((c) => c.is_active !== false);
            const compVal = (k: string) => comps.find((c) => c.kind === k)?.default_full_marks ?? "";
            return (
              <div key={s.id} className={`rounded-xl border p-3 text-sm ${s.is_active ? "border-[#E8D49A] bg-white" : "border-line bg-white/50 text-muted"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-base text-[#111111]">{classes?.find((c) => c.id === s.class_id)?.name_bn}</strong> ·{" "}
                    <span className="font-bold">{s.name_bn || s.name}</span>
                    {s.is_optional && <span className="ml-2 rounded-full bg-[#FBE9B0] px-2 py-0.5 text-xs font-bold">৪র্থ/ঐচ্ছিক</span>}
                    {s.group_id && <span className="ml-2 text-xs text-[#6B4E0E]">({groups?.find((g) => g.id === s.group_id)?.name_bn})</span>}
                    <span className="ml-2 text-xs text-muted">
                      [{comps.map((c) => `${c.kind.toUpperCase()} ${c.default_full_marks}`).join(" + ")}]
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-bold ${s.is_active ? "text-[#8A6410]" : "text-danger"}`}>{s.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"}</span>
                    {s.is_active ? (
                      <form action={deactivateSubjectAction}>
                        <input type="hidden" name="subjectId" value={s.id} />
                        <button className="text-xs font-semibold text-danger underline">নিষ্ক্রিয় করুন</button>
                      </form>
                    ) : (
                      <form action={reactivateSubjectAction}>
                        <input type="hidden" name="subjectId" value={s.id} />
                        <button className="text-xs font-bold text-[#6B4E0E] underline">আবার সক্রিয় করুন</button>
                      </form>
                    )}
                  </div>
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-[#6B4E0E]">নাম বা পূর্ণমান সম্পাদনা করুন</summary>
                  <ActionForm action={updateSubjectAction} submit="পরিবর্তন সংরক্ষণ" className="mt-2 grid gap-2 border-t border-line pt-2 sm:grid-cols-4">
                    <input type="hidden" name="subjectId" value={s.id} />
                    <Field label="ইংরেজি নাম"><input name="name" required defaultValue={s.name} className={inputCls} /></Field>
                    <Field label="বাংলা নাম"><input name="nameBn" defaultValue={s.name_bn ?? ""} className={inputCls} /></Field>
                    <Field label="কোড"><input name="code" defaultValue={s.code ?? ""} className={inputCls} /></Field>
                    <Field label="ক্রম"><input name="order" type="number" defaultValue={s.display_order} className={inputCls} /></Field>
                    {KINDS.map(([k, label]) => (
                      <Field key={k} label={label}><input name={`c_${k}`} type="number" min="1" step="0.5" defaultValue={compVal(k)} className={inputCls} /></Field>
                    ))}
                    <label className="self-end pb-2 text-xs font-bold"><input type="checkbox" name="isOptional" defaultChecked={s.is_optional} /> ঐচ্ছিক/৪র্থ</label>
                  </ActionForm>
                </details>
              </div>
            );
          })}
          {subjects?.length === 0 && <p className="text-sm text-muted">এখনো কোনো বিষয় যোগ করা হয়নি। উপরের ‘১ ক্লিকে যোগ করুন’ ব্যবহার করুন।</p>}
        </div>
      </section>
    </main>
  );
}
