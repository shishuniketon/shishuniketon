export const instant = false;

import Link from "next/link";
import { ActionForm, Field, inputCls } from "@/components/action-form";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { addTeacher, assignTeacherAction } from "../../actions";
import { removeAssignmentAction, resetTeacherPasswordAction, updateTeacherAction } from "../../super-actions";

export const metadata = { title: "শিক্ষক ও দায়িত্ব" };

export default async function TeachersPage() {
  await requireRole(ADMIN_ROLES);
  const db = supabaseAdmin();
  const [{ data: teachers }, { data: classes }, { data: sections }, { data: subjects }, { data: sessions }, { data: assigns }] = await Promise.all([
    db.from("teachers").select("id, profile_id, designation, qualification, is_active, profiles ( full_name, email, phone )").order("created_at", { ascending: false }),
    db.from("classes").select("id, name, name_bn").eq("is_active", true).order("display_order"),
    db.from("sections").select("id, name, name_bn, class_id").eq("is_active", true),
    db.from("subjects").select("id, name, name_bn, class_id").eq("is_active", true),
    db.from("academic_sessions").select("id, name, is_current").eq("is_active", true).order("name", { ascending: false }),
    db.from("teacher_assignments").select("id, teacher_id, class_id, section_id, subject_id, is_class_teacher"),
  ]);

  const nm = (x?: { name: string; name_bn: string | null }) => x?.name_bn || x?.name || "সব";

  return (
    <main className="grid max-w-5xl gap-8">
      <PageHeader
        title="শিক্ষক ও শ্রেণি-বিষয় দায়িত্ব"
        subtitle="নতুন শিক্ষকের অ্যাকাউন্ট তৈরি করুন, পাসওয়ার্ড রিসেট করুন এবং কোন শিক্ষক কোন শ্রেণি ও বিষয়ের নম্বর দেবেন তা নির্ধারণ করুন।"
        steps={[
          "বাম দিকের ফর্ম থেকে শিক্ষকের নাম ও ইমেইল দিয়ে ‘শিক্ষক যোগ করুন’ চাপলে একটি অস্থায়ী পাসওয়ার্ড দেখাবে—ওটি শিক্ষককে দিয়ে দিন।",
          "ডান দিকের ফর্ম থেকে শিক্ষক, শ্রেণি, শাখা এবং বিষয় (অথবা সব বিষয়) বেছে দায়িত্ব দিন।",
          "‘শ্রেণি শিক্ষক’ টিক দিলে ওই শিক্ষক সেই শ্রেণির হাজিরা ও ফলাফল দেখতে পারবেন।",
        ]}
        backHref="/staff"
        actions={<Link href="/staff/exams" className="rounded-lg border border-[#C8961E] bg-white px-4 py-2 text-sm font-bold hover:bg-[#F2DA94]">পরবর্তী: পরীক্ষা তৈরি →</Link>}
      />

      <div className="grid gap-6 md:grid-cols-2">
        <section className={panelCard}>
          <h2 className="text-lg font-extrabold">১. নতুন শিক্ষক যোগ করুন</h2>
          <ActionForm action={addTeacher} submit="শিক্ষক যোগ করুন" className="mt-3 grid gap-3">
            <Field label="পূর্ণ নাম *"><input name="fullName" required placeholder="যেমন: মো. রফিকুল ইসলাম" className={inputCls} /></Field>
            <Field label="ইমেইল ঠিকানা (এটিই লগইন আইডি) *"><input name="email" type="email" required placeholder="teacher@example.com" className={inputCls} /></Field>
            <Field label="মোবাইল নম্বর"><input name="phone" placeholder="01XXXXXXXXX" className={inputCls} /></Field>
            <Field label="পদবি"><input name="designation" placeholder="সহকারী শিক্ষক" className={inputCls} /></Field>
            <Field label="শিক্ষাগত যোগ্যতা"><input name="qualification" placeholder="এম.এ / বি.এসসি" className={inputCls} /></Field>
          </ActionForm>
        </section>

        <section className={panelCard}>
          <h2 className="text-lg font-extrabold">২. শিক্ষককে শ্রেণি ও বিষয় দায়িত্ব দিন</h2>
          <ActionForm action={assignTeacherAction} submit="দায়িত্ব দিন" className="mt-3 grid gap-3">
            <Field label="শিক্ষক">
              <select name="teacherId" required className={inputCls}>
                {teachers?.filter((t) => t.is_active).map((t) => (
                  <option key={t.id} value={t.id}>{(t.profiles as unknown as { full_name: string })?.full_name}</option>
                ))}
              </select>
            </Field>
            <Field label="শিক্ষাবর্ষ">
              <select name="sessionId" className={inputCls} defaultValue={sessions?.find((s) => s.is_current)?.id}>
                {sessions?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="শ্রেণি">
              <select name="classId" required className={inputCls}>
                {classes?.map((c) => <option key={c.id} value={c.id}>{nm(c)}</option>)}
              </select>
            </Field>
            <Field label="শাখা">
              <select name="sectionId" className={inputCls}>
                <option value="">সব শাখা</option>
                {sections?.map((s) => <option key={s.id} value={s.id}>{nm(classes?.find((c) => c.id === s.class_id))} · {nm(s)}</option>)}
              </select>
            </Field>
            <Field label="বিষয় (ফাঁকা রাখলে ওই শ্রেণির সব বিষয় পাবেন)">
              <select name="subjectId" className={inputCls}>
                <option value="">সব বিষয়</option>
                {subjects?.map((s) => <option key={s.id} value={s.id}>{nm(classes?.find((c) => c.id === s.class_id))} · {nm(s)}</option>)}
              </select>
            </Field>
            <label className="text-sm font-semibold"><input type="checkbox" name="isClassTeacher" /> শ্রেণি শিক্ষক (Class Teacher)</label>
          </ActionForm>
        </section>
      </div>

      <section className={panelCard}>
        <h2 className="mb-3 text-lg font-extrabold">সকল শিক্ষক ও বর্তমান দায়িত্ব ({teachers?.length ?? 0} জন)</h2>
        <div className="grid gap-3">
          {teachers?.map((t) => {
            const p = t.profiles as unknown as { full_name: string; email: string | null; phone: string | null } | null;
            const myAssigns = assigns?.filter((a) => a.teacher_id === t.id) ?? [];
            return (
              <div key={t.id} className={`rounded-xl border p-4 text-sm ${t.is_active ? "border-[#E8D49A] bg-white" : "border-line bg-white/60 text-muted"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-base font-extrabold text-[#111111]">
                      {p?.full_name}
                      {!t.is_active && <span className="ml-2 rounded bg-red-100 px-2 py-0.5 text-xs text-danger">নিষ্ক্রিয়</span>}
                    </p>
                    <p className="text-xs text-[#4A4535]">
                      {t.designation || "শিক্ষক"} {t.qualification ? `· ${t.qualification}` : ""} · ইমেইল: {p?.email || "—"} {p?.phone ? `· মোবাইল: ${p.phone}` : ""}
                    </p>
                  </div>
                  {t.profile_id && (
                    <ActionForm action={resetTeacherPasswordAction} submit="পাসওয়ার্ড রিসেট" className="grid gap-1">
                      <input type="hidden" name="profileId" value={t.profile_id} />
                    </ActionForm>
                  )}
                </div>

                {myAssigns.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {myAssigns.map((a) => (
                      <li key={a.id} className="inline-flex items-center gap-2 rounded-full border border-[#D9B25A] bg-[#FDF9EC] px-3 py-1 text-xs font-semibold">
                        <span>
                          {nm(classes?.find((c) => c.id === a.class_id))} · {nm(sections?.find((s) => s.id === a.section_id))} · {nm(subjects?.find((s) => s.id === a.subject_id))}
                          {a.is_class_teacher ? " (শ্রেণি শিক্ষক)" : ""}
                        </span>
                        <form action={removeAssignmentAction}>
                          <input type="hidden" name="assignmentId" value={a.id} />
                          <button title="দায়িত্ব সরান" className="font-bold text-danger hover:underline">×</button>
                        </form>
                      </li>
                    ))}
                  </ul>
                )}

                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-bold text-[#6B4E0E]">শিক্ষকের তথ্য ও অবস্থা পরিবর্তন করুন</summary>
                  <ActionForm action={updateTeacherAction} submit="আপডেট করুন" className="mt-2 grid gap-2 border-t border-line pt-2 sm:grid-cols-4">
                    <input type="hidden" name="teacherId" value={t.id} />
                    <Field label="পূর্ণ নাম"><input name="fullName" required defaultValue={p?.full_name ?? ""} className={inputCls} /></Field>
                    <Field label="মোবাইল"><input name="phone" defaultValue={p?.phone ?? ""} className={inputCls} /></Field>
                    <Field label="পদবি"><input name="designation" defaultValue={t.designation ?? ""} className={inputCls} /></Field>
                    <Field label="যোগ্যতা"><input name="qualification" defaultValue={t.qualification ?? ""} className={inputCls} /></Field>
                    <label className="text-xs font-bold"><input type="checkbox" name="isActive" defaultChecked={t.is_active} /> সক্রিয়</label>
                  </ActionForm>
                </details>
              </div>
            );
          })}
          {teachers?.length === 0 && <p className="text-sm text-muted">এখনো কোনো শিক্ষক যোগ করা হয়নি।</p>}
        </div>
      </section>
    </main>
  );
}
