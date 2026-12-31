export const instant = false;

import Link from "next/link";
import { ActionForm, Field, inputCls } from "@/components/action-form";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { whatsappLink } from "@/lib/messaging/whatsapp";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  confirmAdmissionAction,
  createAdmissionCycleAction,
  toggleAdmissionCycleAction,
  updateApplicationStatusAction,
} from "../super-actions";

export const metadata = { title: "ভর্তি আবেদন ব্যবস্থাপনা" };

const STATUS_BN: Record<string, string> = {
  submitted: "নতুন জমা",
  under_review: "যাচাই চলছে",
  test: "ভর্তি পরীক্ষা",
  selected: "নির্বাচিত",
  waitlisted: "অপেক্ষমাণ",
  rejected: "বাতিল",
  confirmed: "ভর্তি সম্পন্ন ✓",
};

export default async function AdmissionsAdminPage({ searchParams }: PageProps<"/staff/admissions">) {
  await requireRole(ADMIN_ROLES);
  const q = await searchParams;
  const db = supabaseAdmin();

  const [{ data: sessions }, { data: classes }, { data: sections }] = await Promise.all([
    db.from("academic_sessions").select("id, name, is_current").eq("is_active", true).order("name", { ascending: false }),
    db.from("classes").select("id, name, name_bn").eq("is_active", true).order("display_order"),
    db.from("sections").select("id, name, name_bn, class_id").eq("is_active", true).order("name"),
  ]);

  let cycles: { id: string; name: string; opens_on: string; closes_on: string; fee: number; is_active: boolean }[] = [];
  let apps: {
    id: string;
    application_no: string;
    student_id: string | null;
    class_id: string;
    student_name: string;
    student_name_bn: string | null;
    father_name: string | null;
    mother_name: string | null;
    phone: string | null;
    whatsapp: string | null;
    birth_reg_no: string | null;
    previous_school: string | null;
    status: string;
    is_duplicate: boolean;
    created_at: string;
    admission_documents: { kind: string; file_path: string }[];
  }[] = [];
  let missingTable = false;

  try {
    const cRes = await db.from("admission_cycles").select("id, name, opens_on, closes_on, fee, is_active").order("created_at", { ascending: false });
    if (cRes.error) missingTable = true;
    else cycles = cRes.data ?? [];

    if (!missingTable) {
      let aQuery = db
        .from("admission_applications")
        .select("id, application_no, student_id, class_id, student_name, student_name_bn, father_name, mother_name, phone, whatsapp, birth_reg_no, previous_school, status, is_duplicate, created_at, admission_documents ( kind, file_path )")
        .order("created_at", { ascending: false })
        .limit(200);
      if (typeof q.status === "string" && q.status) aQuery = aQuery.eq("status", q.status);
      const aRes = await aQuery;
      apps = (aRes.data ?? []) as unknown as typeof apps;
    }
  } catch {
    missingTable = true;
  }

  const nm = (x?: { name: string; name_bn: string | null }) => x?.name_bn || x?.name || "";

  return (
    <main className="grid max-w-6xl gap-8">
      <PageHeader
        title="ভর্তি আবেদন ও আসন ব্যবস্থাপনা"
        subtitle="অনলাইন ভর্তি সেশন চালু করুন, আসন সংখ্যা নির্ধারণ করুন এবং আসা আবেদনগুলো যাচাই করে ১ ক্লিকে শিক্ষার্থী হিসেবে ভর্তি চূড়ান্ত করুন।"
        steps={[
          "১. ‘নতুন ভর্তি সেশন চালু করুন’ থেকে তারিখ ও শ্রেণি অনুযায়ী আসন সংখ্যা দিয়ে সেভ করুন।",
          "২. পাবলিক সাইটের ‘ভর্তি’ পাতায় অভিভাবকরা অনলাইন আবেদন ফর্ম পাবেন।",
          "৩. আবেদন এলে এখান থেকে ‘নির্বাচিত’ করে শাখা বেছে ‘ভর্তি নিশ্চিত করুন’ চাপলেই শিক্ষার্থীর আইডি, রোল ও অভিভাবক লগইন তৈরি হয়ে যাবে!",
        ]}
        backHref="/staff"
      />

      {missingTable ? (
        <p className={panelCard}>ভর্তি সিস্টেমের টেবিলগুলো (<code>0003_operations.sql</code>) এখনো ডাটাবেসে তৈরি হয়নি। SQL রান করলেই এখানে সব চালু হবে।</p>
      ) : (
        <>
          <section className={panelCard}>
            <h2 className="text-lg font-extrabold">১. নতুন ভর্তি সেশন চালু করুন</h2>
            <ActionForm action={createAdmissionCycleAction} submit="ভর্তি সেশন চালু করুন" className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="শিক্ষাবর্ষ">
                <select name="sessionId" defaultValue={sessions?.find((s) => s.is_current)?.id} className={inputCls}>
                  {sessions?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </Field>
              <Field label="সেশনের নাম *"><input name="name" required placeholder="ভর্তি সেশন ২০২৭" className={inputCls} /></Field>
              <Field label="আবেদন ফি (টাকা)"><input name="fee" type="number" min="0" defaultValue={200} className={inputCls} /></Field>
              <Field label="আবেদন শুরুর তারিখ *"><input name="opensOn" type="date" required className={inputCls} /></Field>
              <Field label="আবেদন শেষের তারিখ *"><input name="closesOn" type="date" required className={inputCls} /></Field>
              <Field label="ভর্তির নিয়মাবলী (ঐচ্ছিক)"><input name="rules" placeholder="জন্মনিবন্ধন ও ছবি আনতে হবে" className={inputCls} /></Field>
              <fieldset className="rounded-xl border border-[#E8D49A] bg-white p-3 sm:col-span-2 lg:col-span-3">
                <legend className="px-1 text-xs font-bold">শ্রেণি অনুযায়ী আসন সংখ্যা (যতটি সিট খালি আছে)</legend>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  {classes?.map((c) => (
                    <Field key={c.id} label={nm(c)}><input name={`seat_${c.id}`} type="number" min="0" defaultValue={30} className={inputCls} /></Field>
                  ))}
                </div>
              </fieldset>
            </ActionForm>

            {cycles.length > 0 && (
              <ul className="mt-4 grid gap-2">
                {cycles.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8D49A] bg-white p-3 text-sm">
                    <span><b>{c.name}</b> · {c.opens_on} থেকে {c.closes_on} · ফি {c.fee} টাকা</span>
                    <form action={toggleAdmissionCycleAction}>
                      <input type="hidden" name="cycleId" value={c.id} />
                      <input type="hidden" name="active" value={c.is_active ? "false" : "true"} />
                      <button className="font-bold underline">{c.is_active ? "চালু আছে (বন্ধ করুন)" : "বন্ধ আছে (চালু করুন)"}</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={panelCard}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold">২. প্রাপ্ত ভর্তি আবেদন ({apps.length}টি)</h2>
              <form className="flex gap-2">
                <select name="status" defaultValue={typeof q.status === "string" ? q.status : ""} className="h-10 border border-[#D9C58F] bg-white px-2 text-sm">
                  <option value="">সব অবস্থা</option>
                  {Object.entries(STATUS_BN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <button className="h-10 rounded-lg bg-[#111111] px-4 text-sm font-bold text-[#F2C230]">ফিল্টার</button>
              </form>
            </div>

            <div className="mt-4 grid gap-3">
              {apps.map((a) => {
                const clsSecs = sections?.filter((s) => s.class_id === a.class_id) ?? [];
                const wa = whatsappLink(a.whatsapp || a.phone, `আসসালামু আলাইকুম। ${a.student_name_bn || a.student_name}-এর ভর্তি আবেদন (${a.application_no}) সম্পর্কে যোগাযোগ করা হচ্ছে।`);
                return (
                  <div key={a.id} className="rounded-xl border border-[#E8D49A] bg-white p-4 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-base font-extrabold">
                          {a.student_name_bn || a.student_name}
                          <span className="ml-2 rounded-full bg-[#FBE9B0] px-2.5 py-0.5 text-xs font-bold">{STATUS_BN[a.status] ?? a.status}</span>
                          {a.is_duplicate && <span className="ml-2 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-danger">সতর্কতা: একই জন্ম নিবন্ধন আগেও আছে</span>}
                        </p>
                        <p className="mt-1 text-xs text-[#4A4535]">
                          আবেদন নং: <b>{a.application_no}</b> · শ্রেণি: <b>{nm(classes?.find((c) => c.id === a.class_id))}</b> · মোবাইল: <b>{a.phone}</b>
                          {a.father_name && ` · পিতা: ${a.father_name}`}
                          {a.birth_reg_no && ` · জন্ম নিবন্ধন: ${a.birth_reg_no}`}
                          {a.previous_school && ` · পূর্বের স্কুল: ${a.previous_school}`}
                        </p>
                        {a.admission_documents?.length > 0 && (
                          <div className="mt-1.5 flex gap-3 text-xs">
                            {a.admission_documents.map((doc) => (
                              <a key={doc.file_path} href={`/api/staff/admission-doc?path=${encodeURIComponent(doc.file_path)}`} target="_blank" rel="noopener noreferrer" className="font-bold text-[#6B4E0E] underline">
                                সংযুক্ত ফাইল দেখুন ({doc.kind === "photo" ? "ছবি" : "জন্ম নিবন্ধন"})
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                      {wa && (
                        <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-[#C8961E] px-3 py-1.5 text-xs font-bold hover:bg-[#F2DA94]">
                          WhatsApp-এ যোগাযোগ
                        </a>
                      )}
                    </div>

                    {a.status === "confirmed" ? (
                      a.student_id && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                          <span className="text-xs font-bold text-[#137333]">ভর্তি চূড়ান্ত ও শিক্ষার্থীর প্রোফাইল তৈরি সম্পন্ন ✓</span>
                          <Link
                            href={`/staff/setup/students/${a.student_id}/admission-form`}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#111111] px-3.5 text-xs font-bold text-[#F2C230] hover:bg-[#2A2A2A]"
                          >
                            ভর্তি ফর্ম ও লগইন স্লিপ (PDF প্রিন্ট) →
                          </Link>
                        </div>
                      )
                    ) : (
                      <div className="mt-3 flex flex-wrap items-end justify-between gap-4 border-t border-line pt-3">
                        <form action={updateApplicationStatusAction} className="flex flex-wrap items-center gap-2">
                          <input type="hidden" name="applicationId" value={a.id} />
                          <select name="status" defaultValue={a.status} className="h-9 border border-[#D9C58F] px-2 text-xs">
                            {Object.entries(STATUS_BN).filter(([k]) => k !== "confirmed").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                          </select>
                          <button className="h-9 rounded-lg border border-[#111111] px-3 text-xs font-bold">অবস্থা বদলান</button>
                        </form>

                        {clsSecs.length > 0 ? (
                          <ActionForm action={confirmAdmissionAction} submit="১ ক্লিকে ভর্তি নিশ্চিত করুন ✓" className="flex flex-wrap items-center gap-2">
                            <input type="hidden" name="applicationId" value={a.id} />
                            <select name="sectionId" required className="h-9 border border-[#D9C58F] px-2 text-xs">
                              {clsSecs.map((sec) => <option key={sec.id} value={sec.id}>শাখা {nm(sec)}</option>)}
                            </select>
                          </ActionForm>
                        ) : (
                          <span className="text-xs text-danger">ভর্তি নিশ্চিত করতে আগে ওই শ্রেণির শাখা তৈরি করুন।</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {apps.length === 0 && <p className="py-4 text-center text-sm text-muted">এখনো কোনো আবেদন আসেনি।</p>}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
