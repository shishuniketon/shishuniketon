export const instant = false;

import { ActionForm, Field, inputCls } from "@/components/action-form";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole, STAFF_ROLES } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { fileRequestAction, reviewRequestAction } from "../actions";

export const metadata = { title: "অনুরোধ ও অনুমোদন" };

const TYPE: Record<string, string> = { leave: "ছুটি", mark_correction: "নম্বর সংশোধন", profile_update: "প্রোফাইল পরিবর্তন", class_subject_change: "শ্রেণি/বিষয় পরিবর্তন", other: "অন্যান্য" };
const STATUS: Record<string, string> = { pending: "অপেক্ষমাণ", approved: "অনুমোদিত", rejected: "প্রত্যাখ্যাত" };

export default async function RequestsPage({ searchParams }: PageProps<"/staff/requests">) {
  const s = await requireRole(STAFF_ROLES);
  const admin = ADMIN_ROLES.includes(s.role);
  const { error } = await searchParams;
  const db = await supabaseServer();
  const adminDb = supabaseAdmin();

  const [reqRes, { data: exams }, { data: sections }, { data: subjects }, { data: classes }] = await Promise.all([
    db.from("change_requests").select("id, type, status, reason, payload, review_note, created_at, profiles!change_requests_requester_id_fkey ( full_name )").order("created_at", { ascending: false }).limit(100),
    adminDb.from("exams").select("id, name, name_bn").order("created_at", { ascending: false }),
    adminDb.from("sections").select("id, name, name_bn, class_id"),
    adminDb.from("subjects").select("id, name, name_bn, class_id").eq("is_active", true),
    adminDb.from("classes").select("id, name, name_bn"),
  ]);
  const reqs = reqRes.error ? [] : (reqRes.data ?? []);
  const missingTable = !!reqRes.error;
  const nm = (x?: { name: string; name_bn: string | null }) => x?.name_bn || x?.name || "";

  return (
    <main className="grid max-w-4xl gap-8">
      <PageHeader
        title="অনুরোধ ও অনুমোদন"
        subtitle="জমার পর নম্বর সংশোধন, ছুটির আবেদন বা অন্য যেকোনো পরিবর্তনের অনুরোধ পাঠান এবং প্রধান শিক্ষক এখান থেকে অনুমোদন বা প্রত্যাখ্যান করুন।"
        backHref="/staff"
      />
      {typeof error === "string" && <p role="alert" className="rounded-xl border border-danger bg-[#FBEDED] p-3 text-sm font-bold text-danger">{error}</p>}

      {missingTable ? (
        <p className={panelCard}>অনুরোধের টেবিল (<code>0003_operations.sql</code>) এখনো ডাটাবেসে তৈরি হয়নি।</p>
      ) : (
        <>
          <section className={panelCard}>
            <h2 className="text-lg font-extrabold">নতুন অনুরোধ পাঠান</h2>
            <ActionForm action={fileRequestAction} submit="অনুরোধ পাঠান" className="mt-3 grid gap-3 md:grid-cols-2">
              <Field label="অনুরোধের ধরন">
                <select name="type" className={inputCls}>{Object.entries(TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              </Field>
              <Field label="কারণ *"><input name="reason" required placeholder="সংক্ষেপে কারণ লিখুন" className={inputCls} /></Field>
              <fieldset className="grid gap-3 rounded-xl border border-[#E8D49A] bg-white p-3 md:col-span-2 md:grid-cols-3">
                <legend className="px-1 text-xs font-bold">নম্বর সংশোধনের জন্য (শুধু ‘নম্বর সংশোধন’ বেছে নিলে পূরণ করুন)</legend>
                <Field label="পরীক্ষা"><select name="examId" className={inputCls}><option value="">—</option>{exams?.map((e) => <option key={e.id} value={e.id}>{nm(e)}</option>)}</select></Field>
                <Field label="শাখা"><select name="sectionId" className={inputCls}><option value="">—</option>{sections?.map((x) => <option key={x.id} value={x.id}>{nm(classes?.find((c) => c.id === x.class_id))} · {nm(x)}</option>)}</select></Field>
                <Field label="বিষয়"><select name="subjectId" className={inputCls}><option value="">—</option>{subjects?.map((x) => <option key={x.id} value={x.id}>{nm(classes?.find((c) => c.id === x.class_id))} · {nm(x)}</option>)}</select></Field>
                <Field label="রোল"><input name="roll" type="number" min="1" className={inputCls} /></Field>
                <Field label="অংশ"><select name="kind" className={inputCls}>{["mcq", "cq", "practical", "viva", "total"].map((k) => <option key={k}>{k}</option>)}</select></Field>
                <Field label="সঠিক নম্বর"><input name="newMarks" type="number" step="0.5" min="0" className={inputCls} /></Field>
              </fieldset>
            </ActionForm>
          </section>

          <section className={panelCard}>
            <h2 className="mb-3 text-lg font-extrabold">অনুরোধের তালিকা ({reqs.length})</h2>
            <ul className="grid gap-3">
              {reqs.map((r) => {
                const p = r.payload as Record<string, string | number | null>;
                return (
                  <li key={r.id} className="rounded-xl border border-[#E8D49A] bg-white p-4 text-sm">
                    <p><strong>{TYPE[r.type] ?? r.type}</strong> · <span className="rounded bg-[#FBE9B0] px-2 py-0.5 text-xs font-bold">{STATUS[r.status] ?? r.status}</span> · {(r.profiles as unknown as { full_name: string })?.full_name}</p>
                    <p className="mt-1 text-[#4A4535]">{r.reason}</p>
                    {r.type === "mark_correction" && <p className="mt-1 font-semibold">রোল {p.roll} ({p.studentName}): {p.oldMarks ?? "নেই"} → <strong>{p.newMarks}</strong></p>}
                    {r.review_note && <p className="mt-1 text-xs text-muted">মন্তব্য: {r.review_note}</p>}
                    {admin && r.status === "pending" && (
                      <form action={reviewRequestAction} className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                        <input type="hidden" name="id" value={r.id} />
                        <input name="note" placeholder="মন্তব্য (ঐচ্ছিক)" className="h-9 border border-[#D9C58F] px-2 text-xs" />
                        <button name="decision" value="approve" className="h-9 rounded-lg bg-[#111111] px-4 text-xs font-bold text-[#F2C230]">অনুমোদন ও প্রয়োগ</button>
                        <button name="decision" value="reject" className="h-9 rounded-lg border border-danger px-4 text-xs font-bold text-danger">প্রত্যাখ্যান</button>
                      </form>
                    )}
                  </li>
                );
              })}
              {reqs.length === 0 && <li className="text-sm text-muted">কোনো অনুরোধ নেই।</li>}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}
