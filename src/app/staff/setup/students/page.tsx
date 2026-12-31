export const instant = false;

import { Download, Printer, Users } from "lucide-react";
import Link from "next/link";
import { ActionForm, Field, inputCls } from "@/components/action-form";
import { PageHeader, panelCard, QuickTip } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { findDuplicateGuardianGroups, getGuardianChildMap } from "@/lib/services/guardians";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { importStudentsAction } from "../../actions";
import {
  guardianLoginResetAction,
  mergeDuplicateGuardiansAction,
  studentLoginResetAction,
  toggleStudentActiveAction,
  updateStudentAction,
} from "../../super-actions";
import { StudentCreateForm } from "./student-create-form";

export const metadata = { title: "শিক্ষার্থী ও অভিভাবক" };

const bn = (v: number | string) => String(v).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

export default async function StudentsPage({ searchParams }: PageProps<"/staff/setup/students">) {
  await requireRole(ADMIN_ROLES);
  const q = await searchParams;
  const db = supabaseAdmin();
  const [{ data: sessions }, { data: sections }, { data: classes }, { data: groups }, dupGroups, { data: allGuardians }] = await Promise.all([
    db.from("academic_sessions").select("id, name, is_current").eq("is_active", true).order("name", { ascending: false }),
    db.from("sections").select("id, name, name_bn, class_id").eq("is_active", true).order("name"),
    db.from("classes").select("id, name_bn, name").eq("is_active", true).order("display_order"),
    db.from("groups").select("id, name, name_bn").eq("is_active", true),
    findDuplicateGuardianGroups(db),
    db.from("guardians").select("id, name, phone, profile_id").eq("is_active", true).order("name").limit(300),
  ]);

  const currentSessionId = typeof q.session === "string" && q.session ? q.session : (sessions?.find((s) => s.is_current)?.id ?? sessions?.[0]?.id ?? "");
  const filterSection = typeof q.section === "string" ? q.section : "";
  const search = typeof q.q === "string" ? q.q.trim().toLowerCase() : "";

  let enrQuery = db
    .from("enrollments")
    .select(
      "id, roll, is_active, class_id, section_id, group_id, students ( id, student_code, name, name_bn, father_name, mother_name, date_of_birth, gender, birth_reg_no, address, is_active, profile_id, student_guardians ( guardians ( id, name, phone, whatsapp, email, profile_id ) ) )",
    )
    .order("roll")
    .limit(300);
  if (currentSessionId) enrQuery = enrQuery.eq("session_id", currentSessionId);
  if (filterSection) enrQuery = enrQuery.eq("section_id", filterSection);
  const [{ data: enrRows }, { data: sessionRolls }] = await Promise.all([
    enrQuery,
    currentSessionId ? db.from("enrollments").select("section_id, roll").eq("session_id", currentSessionId) : Promise.resolve({ data: [] }),
  ]);

  const nextRolls: Record<string, number> = {};
  for (const sr of sessionRolls ?? []) {
    const sid = sr.section_id as string;
    nextRolls[sid] = Math.max(nextRolls[sid] ?? 1, Number(sr.roll) + 1);
  }

  type Enr = {
    id: string;
    roll: number;
    is_active: boolean;
    class_id: string;
    section_id: string;
    group_id: string | null;
    students: {
      id: string;
      student_code: string;
      name: string;
      name_bn: string | null;
      father_name: string | null;
      mother_name: string | null;
      date_of_birth: string | null;
      gender: string | null;
      birth_reg_no: string | null;
      address: string | null;
      is_active: boolean;
      profile_id: string | null;
      student_guardians: { guardians: { id: string; name: string; phone: string | null; whatsapp: string | null; email: string | null; profile_id: string | null } }[];
    };
  };

  const all = ((enrRows ?? []) as unknown as Enr[]).filter((r) => {
    if (!search) return true;
    const g = r.students.student_guardians[0]?.guardians;
    return [r.students.name, r.students.name_bn, r.students.student_code, String(r.roll), g?.name, g?.phone].some((x) => x?.toLowerCase().includes(search));
  });

  const visibleGuardianIds = [...new Set(all.map((r) => r.students.student_guardians?.[0]?.guardians?.id).filter(Boolean))] as string[];
  const childMap = await getGuardianChildMap(db, visibleGuardianIds);

  const nm = (x?: { name: string; name_bn: string | null }) => x?.name_bn || x?.name || "";
  const sectionOpts = (sections ?? []).map((s) => ({ id: s.id as string, label: `${nm(classes?.find((c) => c.id === s.class_id))} · ${nm(s)}` }));
  const groupOpts = (groups ?? []).map((g) => ({ id: g.id as string, label: nm(g) }));

  return (
    <main className="grid max-w-6xl gap-8">
      <PageHeader
        title="শিক্ষার্থী ও অভিভাবক ব্যবস্থাপনা"
        subtitle="নতুন শিক্ষার্থী ভর্তি করুন (একে একে ফর্মে অথবা Excel ফাইল দিয়ে), ভাই-বোনদের এক অভিভাবক অ্যাকাউন্টে যুক্ত করুন এবং মোবাইল লগইন তৈরি করুন।"
        steps={[
          "১. একই মোবাইল নম্বর বা অভিভাবক দিলে সিস্টেম স্বয়ংক্রিয়ভাবে জানিয়ে দেবে অভিভাবক আগে থেকেই আছেন এবং নতুন সন্তানকে তার সাথে লিংক করবে।",
          "২. পুরো শ্রেণির তালিকা একসাথে তুলতে চাইলে ‘নমুনা Excel ডাউনলোড করুন’ চাপুন—একই অভিভাবক মোবাইল থাকলে তাও অটো-লিংক হবে।",
          "৩. তালিকা থেকে যেকোনো অভিভাবকের ‘লগইন তৈরি / পাসওয়ার্ড রিসেট’ চাপলে একটি লগইনেই তার সকল সন্তান ও বছরভিত্তিক বকেয়া দেখাবে।",
        ]}
        backHref="/staff"
        actions={
          <Link href="/staff/setup/promotion" className="rounded-lg border border-[#C8961E] bg-white px-4 py-2 text-sm font-bold hover:bg-[#F2DA94]">
            বছর শেষে শ্রেণি উত্তীর্ণ →
          </Link>
        }
      />

      {sections?.length === 0 && (
        <QuickTip title="আগে শাখা তৈরি করা প্রয়োজন">
          কোনো শ্রেণিতে এখনো শাখা নেই। <Link href="/staff/setup/sections" className="font-bold underline">শাখা সেটআপ পাতায় যান</Link> এবং ১ ক্লিকে শাখা তৈরি করুন।
        </QuickTip>
      )}

      {dupGroups.length > 0 && (
        <div className="rounded-2xl border-2 border-[#C8961E] bg-[#FFFBEB] p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-extrabold text-[#111111]">
                একই মোবাইল নম্বরের আলাদা অভিভাবক রেকর্ড পাওয়া গেছে ({bn(dupGroups.length)}টি পরিবার)
              </h2>
              <p className="mt-1 text-xs leading-5 text-[#4A4535]">
                আগে যোগ করা ভাই-বোন আলাদা অভিভাবক রেকর্ডে থাকলে নিচের বাটনে ১ ক্লিক করলেই তারা একই অভিভাবক অ্যাকাউন্টে যুক্ত হয়ে যাবে।
              </p>
            </div>
            <ActionForm action={mergeDuplicateGuardiansAction} submit="সব ভাই-বোন ও ডুপ্লিকেট অভিভাবক একত্র করুন" />
          </div>
        </div>
      )}

      {/* Two easy ways to add/admit students */}
      <div className="grid gap-6">
        <section className={panelCard}>
          <h2 className="text-lg font-extrabold text-[#111111]">উপায় ১: নতুন শিক্ষার্থী ভর্তি ফর্ম (লগইন ও প্রিন্ট স্লিপসহ)</h2>
          <p className="mt-1 text-xs text-muted">
            ভর্তির সময় শিক্ষার্থীর ছবি, পিতা-মাতা, ঠিকানা, জন্ম নিবন্ধন সবকিছু পূরণ করে সাবমিট করলেই শিক্ষার্থী আইডি, রোল, পোর্টাল লগইন-পাসওয়ার্ড এবং প্রিন্টযোগ্য ভর্তি ফর্ম (PDF) সাথে সাথে তৈরি হবে।
          </p>
          <StudentCreateForm
            sessions={(sessions ?? []).map((s) => ({ id: s.id as string, name: s.name as string }))}
            currentSessionId={currentSessionId}
            sections={sectionOpts}
            groups={groupOpts}
            nextRolls={nextRolls}
          />
        </section>

        <section className={panelCard}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-[#111111]">উপায় ২: ফাইল (Excel / CSV) দিয়ে একসাথে আমদানি</h2>
              <p className="mt-1 text-xs text-muted">একবারে পুরো শ্রেণির সব শিক্ষার্থী তুলতে পছন্দের ফরম্যাটের নমুনা ফাইল নামান।</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["xlsx", "csv", "tsv"] as const).map((fmt) => (
                <a
                  key={fmt}
                  href={`/staff/setup/students/sample?format=${fmt}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#C8961E] bg-white px-2.5 py-1.5 text-xs font-bold text-[#111111] hover:bg-[#F2DA94]"
                >
                  <Download size={13} /> নমুনা .{fmt}
                </a>
              ))}
            </div>
          </div>
          <ActionForm action={importStudentsAction} submit="ফাইল থেকে আমদানি করুন" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="শিক্ষাবর্ষ">
              <select name="sessionId" defaultValue={currentSessionId} className={inputCls}>
                {sessions?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="শ্রেণি ও শাখা">
              <select name="sectionId" required className={inputCls}>
                {sectionOpts.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </Field>
            <Field label="বিভাগ (৯ম–১০ম, ঐচ্ছিক)">
              <select name="groupId" className={inputCls}><option value="">নেই</option>{groupOpts.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>
            </Field>
            <Field label=".xlsx, .csv অথবা .tsv ফাইল বাছুন">
              <input type="file" name="file" accept=".xlsx,.csv,.tsv,.txt" required className="mt-1 block w-full rounded-lg border border-dashed border-[#C8961E] bg-white p-2 text-sm" />
            </Field>
            <p className="text-xs text-muted">একই অভিভাবকের মোবাইল নম্বর থাকলে আলাদা ডুপ্লিকেট তৈরি না হয়ে স্বয়ংক্রিয়ভাবে একই অভিভাবকের সাথে যুক্ত হবে।</p>
          </ActionForm>
        </section>
      </div>

      {/* Student Directory */}
      <section className={panelCard}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-[#111111]">শিক্ষার্থী তালিকা ({bn(all.length)} জন)</h2>
            <p className="text-xs text-muted">শ্রেণি, শাখা বা নাম/রোল/অভিভাবকের মোবাইল দিয়ে খুঁজুন, ভাই-বোন দেখুন ও তথ্য সংশোধন করুন।</p>
          </div>
          <form className="flex flex-wrap items-end gap-2">
            <select name="session" defaultValue={currentSessionId} className="h-10 border border-[#D9C58F] bg-white px-2 text-sm">
              {sessions?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select name="section" defaultValue={filterSection} className="h-10 border border-[#D9C58F] bg-white px-2 text-sm">
              <option value="">সব শ্রেণি ও শাখা</option>
              {sectionOpts.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
            <input name="q" defaultValue={search} placeholder="নাম, রোল বা মোবাইল…" className="h-10 border border-[#D9C58F] bg-white px-3 text-sm" />
            <button className="h-10 rounded-lg bg-[#111111] px-4 text-sm font-bold text-[#F2C230]">খুঁজুন</button>
          </form>
        </div>

        <div className="mt-4 grid gap-3">
          {all.map((r) => {
            const stu = r.students;
            const guard = stu.student_guardians?.[0]?.guardians;
            const siblings = guard ? (childMap.get(guard.id) ?? []) : [];
            const thisSummary = siblings.find((x) => x.studentId === stu.id);
            const cls = classes?.find((c) => c.id === r.class_id);
            const sec = sections?.find((s) => s.id === r.section_id);
            return (
              <div key={r.id} className={`rounded-xl border p-4 text-sm ${stu.is_active ? "border-[#E8D49A] bg-white" : "border-line bg-white/60 text-muted"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="flex flex-wrap items-center gap-2 text-base font-extrabold text-[#111111]">
                      <span>রোল {bn(r.roll)} · {stu.name_bn || stu.name}</span>
                      {stu.name_bn && <span className="text-xs font-normal text-muted">({stu.name})</span>}
                      {siblings.length > 1 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FBE9B0] px-2.5 py-0.5 text-[11px] font-bold text-[#6B4E0E]">
                          <Users size={11} /> অভিভাবকের {bn(siblings.length)} সন্তান যুক্ত
                        </span>
                      )}
                      {thisSummary && thisSummary.totalDue > 0 && (
                        <span className="rounded-full bg-[#FBEDED] px-2.5 py-0.5 text-[11px] font-bold text-danger">
                          বকেয়া: {thisSummary.dueByYear.map((y) => `${y.sessionName}: ${bn(y.dueAmount)}৳`).join(", ")}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-[#4A4535]">
                      {nm(cls)} · শাখা {nm(sec)} · আইডি: <b>{stu.student_code}</b>
                      {stu.father_name && ` · পিতা: ${stu.father_name}`}
                      {guard && ` · অভিভাবক: ${guard.name}`}
                      {guard?.phone && ` · মোবাইল: ${guard.phone}`}
                    </p>
                    {siblings.length > 1 && (
                      <div className="mt-2 rounded-lg border border-[#EFEAD9] bg-[#FDF9EC] p-2 text-xs">
                        <span className="font-bold text-[#6B4E0E]">একই অভিভাবকের সকল সন্তান: </span>
                        {siblings.map((c, idx) => (
                          <span key={c.studentId}>
                            {idx > 0 ? " | " : ""}
                            <b>{c.nameBn || c.name}</b> ({c.current ? `${c.current.sessionName} · ${c.current.className} · রোল ${bn(c.current.roll)}` : c.studentCode}
                            {c.totalDue > 0 ? ` — বকেয়া ${c.dueByYear.map((y) => `${y.sessionName}: ${bn(y.dueAmount)}৳`).join("/")}` : " — পরিশোধিত ✓"})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/staff/setup/students/${stu.id}/admission-form`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-bold text-[#F2C230] hover:bg-[#2A2A2A]"
                    >
                      <Printer size={13} /> ভর্তি ফর্ম / PDF
                    </Link>
                    {guard && (
                      <ActionForm action={guardianLoginResetAction} submit={guard.profile_id ? "অভিভাবক পাসওয়ার্ড রিসেট" : "অভিভাবক লগইন তৈরি"} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="guardianId" value={guard.id} />
                      </ActionForm>
                    )}
                    <ActionForm action={studentLoginResetAction} submit={stu.profile_id ? "শিক্ষার্থী পাসওয়ার্ড রিসেট" : "শিক্ষার্থী লগইন তৈরি"} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="studentId" value={stu.id} />
                    </ActionForm>
                    <form action={toggleStudentActiveAction}>
                      <input type="hidden" name="studentId" value={stu.id} />
                      <input type="hidden" name="active" value={stu.is_active ? "false" : "true"} />
                      <button className={`rounded border px-2.5 py-1.5 text-xs font-bold ${stu.is_active ? "border-danger text-danger" : "border-[#C8961E] text-[#6B4E0E]"}`}>
                        {stu.is_active ? "নিষ্ক্রিয় করুন" : "সক্রিয় করুন"}
                      </button>
                    </form>
                  </div>
                </div>

                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-bold text-[#6B4E0E]">তথ্য সংশোধন ও অভিভাবক লিংক করুন</summary>
                  <ActionForm action={updateStudentAction} submit="সংরক্ষণ করুন" className="mt-3 grid gap-2 border-t border-line pt-3 sm:grid-cols-4">
                    <input type="hidden" name="enrollmentId" value={r.id} />
                    <input type="hidden" name="studentId" value={stu.id} />
                    <Field label="শ্রেণি ও শাখা">
                      <select name="sectionId" defaultValue={r.section_id} className={inputCls}>
                        {sectionOpts.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                      </select>
                    </Field>
                    <Field label="রোল"><input name="roll" type="number" min="1" required defaultValue={r.roll} className={inputCls} /></Field>
                    <Field label="নাম (English)"><input name="name" required defaultValue={stu.name} className={inputCls} /></Field>
                    <Field label="বাংলা নাম"><input name="nameBn" defaultValue={stu.name_bn ?? ""} className={inputCls} /></Field>
                    <Field label="পিতার নাম"><input name="father" defaultValue={stu.father_name ?? ""} className={inputCls} /></Field>
                    <Field label="মাতার নাম"><input name="mother" defaultValue={stu.mother_name ?? ""} className={inputCls} /></Field>
                    <Field label="জন্ম তারিখ"><input name="dob" type="date" defaultValue={stu.date_of_birth ?? ""} className={inputCls} /></Field>
                    <Field label="জন্ম নিবন্ধন নম্বর"><input name="birthRegNo" defaultValue={stu.birth_reg_no ?? ""} className={inputCls} /></Field>
                    <Field label="লিঙ্গ">
                      <select name="gender" defaultValue={stu.gender ?? ""} className={inputCls}>
                        <option value="">নির্বাচন করুন</option>
                        <option value="Boy">ছাত্র</option>
                        <option value="Girl">ছাত্রী</option>
                      </select>
                    </Field>
                    <Field label="অভিভাবক মোবাইল"><input name="phone" defaultValue={guard?.phone ?? ""} className={inputCls} /></Field>
                    <Field label="ইমেইল"><input name="email" defaultValue={guard?.email ?? ""} className={inputCls} /></Field>
                    <Field label="ঠিকানা"><input name="address" defaultValue={stu.address ?? ""} className={inputCls} /></Field>
                    <div className="sm:col-span-4">
                      <Field label="অন্য বিদ্যমান অভিভাবকের সাথে লিংক পরিবর্তন (ভাই-বোন যুক্ত করতে)">
                        <select name="existingGuardianId" defaultValue="" className={inputCls}>
                          <option value="">-- পরিবর্তন করবেন না (মোবাইল নম্বর মিললে অটো-লিংক হবে) --</option>
                          {(allGuardians ?? []).map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name} {g.phone ? `(${g.phone})` : ""} {g.profile_id ? "✓ লগইন আছে" : ""}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </div>
                  </ActionForm>
                </details>
              </div>
            );
          })}
          {all.length === 0 && <p className="py-6 text-center text-sm text-muted">কোনো শিক্ষার্থী পাওয়া যায়নি।</p>}
        </div>
      </section>
    </main>
  );
}
