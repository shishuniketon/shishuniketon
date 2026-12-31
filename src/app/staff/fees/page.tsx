export const instant = false;

import Link from "next/link";
import { ActionForm, Field, inputCls } from "@/components/action-form";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { feeDueWhatsappLink } from "@/lib/services/fees";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  addLedgerEntryAction,
  addWaiverAction,
  collectFeeAction,
  createFeeStructureAction,
  createSalaryAction,
  generateInvoicesAction,
  paySalaryAction,
  toggleFeeStructureAction,
} from "../super-actions";

export const metadata = { title: "ফি, রসিদ ও হিসাব" };

const bn = (n: number | string) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
const KIND_BN: Record<string, string> = { admission: "ভর্তি ফি", monthly: "মাসিক বেতন", exam: "পরীক্ষার ফি", session: "সেশন চার্জ", misc: "অন্যান্য" };

export default async function FeesPage({ searchParams }: PageProps<"/staff/fees">) {
  await requireRole(ADMIN_ROLES);
  const q = await searchParams;
  const tab = typeof q.tab === "string" ? q.tab : "collect";
  const db = supabaseAdmin();
  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);

  const [{ data: sessions }, { data: classes }, { data: teachers }] = await Promise.all([
    db.from("academic_sessions").select("id, name, is_current").eq("is_active", true).order("name", { ascending: false }),
    db.from("classes").select("id, name, name_bn").eq("is_active", true).order("display_order"),
    db.from("teachers").select("id, designation, profiles ( full_name )").eq("is_active", true),
  ]);
  const currentSession = sessions?.find((s) => s.is_current)?.id ?? sessions?.[0]?.id ?? "";
  const nm = (x?: { name: string; name_bn: string | null } | null) => x?.name_bn || x?.name || "";

  let missingTable = false;
  let structures: { id: string; class_id: string; session_id: string; kind: string; name: string; amount: number; is_active: boolean }[] = [];
  let invoices: {
    id: string;
    title: string;
    amount: number;
    discount: number;
    status: string;
    due_on: string | null;
    enrollments: {
      roll: number;
      class_id: string;
      classes: { name: string; name_bn: string | null };
      sections: { name: string; name_bn: string | null };
      students: { id: string; name: string; name_bn: string | null; student_code: string; student_guardians: { guardians: { whatsapp: string | null; phone: string | null } }[] };
    };
    payments: { id: string; receipt_no: string; amount: number; paid_on: string }[];
  }[] = [];
  let ledger: { id: string; on_date: string; kind: "income" | "expense"; category: string; description: string | null; amount: number }[] = [];
  let salaries: { id: string; staff_name: string; designation: string | null; month: string; basic_amount: number; bonus: number; deduction: number; net_amount: number; status: string; paid_on: string | null }[] = [];
  let studentsList: { id: string; student_code: string; name: string; name_bn: string | null }[] = [];
  let feeTpl: string | null = null;

  try {
    const [fsRes, invRes, ledRes, salRes, stuRes, tplRes] = await Promise.all([
      db.from("fee_structures").select("id, class_id, session_id, kind, name, amount, is_active").order("created_at", { ascending: false }),
      db
        .from("fee_invoices")
        .select(
          "id, title, amount, discount, status, due_on, enrollments ( roll, class_id, classes ( name, name_bn ), sections ( name, name_bn ), students ( id, name, name_bn, student_code, student_guardians ( guardians ( whatsapp, phone ) ) ) ), payments ( id, receipt_no, amount, paid_on )",
        )
        .neq("status", "cancelled")
        .order("created_at", { ascending: false })
        .limit(150),
      db.from("ledger_entries").select("id, on_date, kind, category, description, amount").order("on_date", { ascending: false }).limit(100),
      db.from("salary_payments").select("id, staff_name, designation, month, basic_amount, bonus, deduction, net_amount, status, paid_on").order("month", { ascending: false }).limit(100),
      db.from("students").select("id, student_code, name, name_bn").eq("is_active", true).order("student_code").limit(400),
      db.from("message_templates").select("body").eq("key", "fee_due").maybeSingle(),
    ]);
    if (fsRes.error) missingTable = true;
    else {
      structures = fsRes.data ?? [];
      invoices = (invRes.data ?? []) as unknown as typeof invoices;
      ledger = (ledRes.data ?? []) as typeof ledger;
      salaries = (salRes.data ?? []) as typeof salaries;
      studentsList = stuRes.data ?? [];
      feeTpl = tplRes.data?.body ?? null;
    }
  } catch {
    missingTable = true;
  }

  const totalIncome = ledger.filter((l) => l.kind === "income").reduce((n, l) => n + Number(l.amount), 0);
  const totalExpense = ledger.filter((l) => l.kind === "expense").reduce((n, l) => n + Number(l.amount), 0);

  const tabs = [
    ["collect", "১. ফি আদায় ও বকেয়া"],
    ["setup", "২. ফি নির্ধারণ ও বিল তৈরি"],
    ["cashbook", "৩. দৈনিক আয়-ব্যয় খাতা"],
    ["salary", "৪. শিক্ষক-কর্মচারী বেতন"],
  ] as const;

  return (
    <main className="grid max-w-6xl gap-6">
      <PageHeader
        title="ফি আদায়, রসিদ ও হিসাব খাতা"
        subtitle="প্রতিটি শ্রেণির ফি ঠিক করুন, মাসিক বিল তৈরি করুন, নগদ বা বিকাশে টাকা জমা নিয়ে প্রিন্ট রসিদ দিন এবং আয়-ব্যয় ও বেতনের হিসাব রাখুন।"
        steps={[
          "প্রথমবার ‘২. ফি নির্ধারণ ও বিল তৈরি’ ট্যাবে গিয়ে প্রতিটি শ্রেণির বেতন/ফি সেট করুন এবং মাসিক বিল তৈরি করুন।",
          "অভিভাবক টাকা দিতে এলে ‘১. ফি আদায় ও বকেয়া’ ট্যাবে গিয়ে শিক্ষার্থীর বিলের পাশে ‘জমা নিন’ চাপুন—তৈরি হবে প্রিন্ট রসিদ।",
          "যাদের বকেয়া আছে তাদের নামের পাশে ১ ক্লিকে WhatsApp-এ তাগাদা পাঠাতে পারবেন।",
        ]}
        backHref="/staff"
      />

      {missingTable ? (
        <p className={panelCard}>ফি ও হিসাবের টেবিলগুলো (<code>0003_operations.sql</code> ও <code>0004_super_admin_and_routines.sql</code>) এখনো ডাটাবেসে তৈরি হয়নি। SQL রান করলেই এখানে সব চালু হবে।</p>
      ) : (
        <>
          <nav className="flex flex-wrap gap-2">
            {tabs.map(([k, label]) => (
              <Link
                key={k}
                href={`/staff/fees?tab=${k}`}
                className={`rounded-xl px-4 py-2.5 text-sm font-bold ${tab === k ? "bg-[#111111] text-[#F2C230]" : "border border-[#C8961E] bg-white hover:bg-[#F2DA94]"}`}
              >
                {label}
              </Link>
            ))}
          </nav>

          {/* Summary Strip */}
          <section className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#D9B25A] bg-[#FDF9EC] p-4">
              <p className="text-xs text-muted">মোট আয় (Cashbook)</p>
              <p className="mt-1 text-2xl font-extrabold text-[#8A6410]">{bn(totalIncome)} ৳</p>
            </div>
            <div className="rounded-xl border border-[#D9B25A] bg-[#FDF9EC] p-4">
              <p className="text-xs text-muted">মোট ব্যয়</p>
              <p className="mt-1 text-2xl font-extrabold text-danger">{bn(totalExpense)} ৳</p>
            </div>
            <div className="rounded-xl border border-[#111111] bg-[#111111] p-4 text-white">
              <p className="text-xs text-white/70">হাতে জমা (Balance)</p>
              <p className="mt-1 text-2xl font-extrabold text-[#F2C230]">{bn(totalIncome - totalExpense)} ৳</p>
            </div>
          </section>

          {tab === "collect" && (
            <section className={panelCard}>
              <h2 className="mb-3 text-lg font-extrabold">শিক্ষার্থীদের বিল, টাকা জমা ও বকেয়া তালিকা ({bn(invoices.length)})</h2>
              {invoices.length === 0 ? (
                <p className="text-sm text-muted">এখনো কোনো বিল তৈরি হয়নি। ‘২. ফি নির্ধারণ ও বিল তৈরি’ ট্যাব থেকে বিল তৈরি করুন।</p>
              ) : (
                <div className="grid gap-3">
                  {invoices.map((inv) => {
                    const paidSum = inv.payments.reduce((n, p) => n + Number(p.amount), 0);
                    const net = Math.max(0, Number(inv.amount) - Number(inv.discount));
                    const due = Math.max(0, net - paidSum);
                    const stu = inv.enrollments.students;
                    const stuName = stu.name_bn || stu.name;
                    const guard = stu.student_guardians?.[0]?.guardians;
                    const wa = due > 0 ? feeDueWhatsappLink(guard?.whatsapp || guard?.phone, feeTpl, { studentName: stuName, amount: due }) : null;
                    return (
                      <div key={inv.id} className="rounded-xl border border-[#E8D49A] bg-white p-4 text-sm">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-base font-extrabold">
                              {stuName} <span className="text-xs font-normal text-muted">({nm(inv.enrollments.classes)} · রোল {bn(inv.enrollments.roll)})</span>
                            </p>
                            <p className="text-xs text-[#4A4535]">
                              {inv.title} · প্রদেয়: <b>{bn(net)} ৳</b> · জমা: <b>{bn(paidSum)} ৳</b> ·{" "}
                              {due > 0 ? <span className="font-bold text-danger">বকেয়া: {bn(due)} ৳</span> : <span className="font-bold text-[#8A6410]">পরিশোধিত ✓</span>}
                            </p>
                            {inv.payments.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-3 text-xs">
                                {inv.payments.map((p) => (
                                  <Link key={p.id} href={`/staff/fees/receipt/${p.id}`} className="font-bold text-[#6B4E0E] underline">
                                    রসিদ দেখুন ({p.receipt_no} · {bn(p.amount)}৳)
                                  </Link>
                                ))}
                              </div>
                            )}
                          </div>
                          {wa && (
                            <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-[#C8961E] px-3 py-1.5 text-xs font-bold hover:bg-[#F2DA94]">
                              WhatsApp বকেয়া বার্তা
                            </a>
                          )}
                        </div>
                        {due > 0 && (
                          <ActionForm action={collectFeeAction} submit="জমা নিন ও রসিদ" className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
                            <input type="hidden" name="invoiceId" value={inv.id} />
                            <Field label="টাকা"><input name="amount" type="number" step="1" min="1" max={due} defaultValue={due} required className="h-9 w-28 border border-[#D9C58F] px-2" /></Field>
                            <Field label="মাধ্যম">
                              <select name="method" className="h-9 border border-[#D9C58F] px-2">
                                <option value="cash">নগদ (Cash)</option>
                                <option value="bkash">বিকাশ</option>
                                <option value="nagad">নগদ (Nagad)</option>
                                <option value="bank">ব্যাংক</option>
                              </select>
                            </Field>
                            <Field label="তারিখ"><input name="paidOn" type="date" defaultValue={today} className="h-9 border border-[#D9C58F] px-2" /></Field>
                          </ActionForm>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {tab === "setup" && (
            <div className="grid gap-6">
              <div className="grid gap-6 md:grid-cols-2">
                <section className={panelCard}>
                  <h2 className="text-lg font-extrabold">১. শ্রেণিভিত্তিক ফি নির্ধারণ</h2>
                  <ActionForm action={createFeeStructureAction} submit="ফি কাঠামো সেভ করুন" className="mt-3 grid gap-3">
                    <Field label="শিক্ষাবর্ষ">
                      <select name="sessionId" defaultValue={currentSession} className={inputCls}>
                        {sessions?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </Field>
                    <Field label="শ্রেণি">
                      <select name="classId" required className={inputCls}>
                        {classes?.map((c) => <option key={c.id} value={c.id}>{nm(c)}</option>)}
                      </select>
                    </Field>
                    <Field label="ফি-এর ধরন">
                      <select name="kind" className={inputCls}>
                        {Object.entries(KIND_BN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </Field>
                    <Field label="বিবরণ *"><input name="name" required placeholder="মাসিক বেতন" className={inputCls} /></Field>
                    <Field label="টাকার পরিমাণ *"><input name="amount" type="number" min="0" required placeholder="500" className={inputCls} /></Field>
                  </ActionForm>
                </section>

                <section className={panelCard}>
                  <h2 className="text-lg font-extrabold">২. পুরো শ্রেণির বিল তৈরি (১ ক্লিক)</h2>
                  <p className="mt-1 text-xs text-muted">কোনো শিক্ষার্থীর ছাড় থাকলে তা স্বয়ংক্রিয়ভাবে বিয়োগ হয়ে বিল তৈরি হবে।</p>
                  <ActionForm action={generateInvoicesAction} submit="শ্রেণির বিল তৈরি করুন" className="mt-3 grid gap-3">
                    <Field label="ফি কাঠামো বেছে নিন">
                      <select name="feeStructureId" required className={inputCls}>
                        {structures.filter((s) => s.is_active).map((s) => (
                          <option key={s.id} value={s.id}>{nm(classes?.find((c) => c.id === s.class_id))} · {s.name} ({bn(s.amount)} ৳)</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="মাস / সময়কাল (যেমন নভেম্বর ২০২৬)"><input name="period" required placeholder="নভেম্বর ২০২৬" className={inputCls} /></Field>
                    <Field label="জমার শেষ তারিখ (ঐচ্ছিক)"><input name="dueOn" type="date" className={inputCls} /></Field>
                  </ActionForm>

                  <hr className="my-5 border-line" />
                  <h3 className="text-base font-extrabold">বিশেষ ছাড় / ওয়েভার (ভাইবোন বা দরিদ্র তহবিল)</h3>
                  <ActionForm action={addWaiverAction} submit="ছাড় যুক্ত করুন" className="mt-3 grid gap-2 sm:grid-cols-2">
                    <input type="hidden" name="sessionId" value={currentSession} />
                    <Field label="শিক্ষার্থী">
                      <select name="studentId" required className={inputCls}>
                        {studentsList.map((st) => <option key={st.id} value={st.id}>{st.student_code} · {st.name_bn || st.name}</option>)}
                      </select>
                    </Field>
                    <Field label="ছাড়ের ধরন">
                      <select name="kind" className={inputCls}><option value="percent">শতাংশ (%)</option><option value="amount">নির্দিষ্ট টাকা (৳)</option></select>
                    </Field>
                    <Field label="পরিমাণ"><input name="value" type="number" min="0" required placeholder="50" className={inputCls} /></Field>
                    <Field label="কারণ"><input name="reason" placeholder="ভাইবোন ছাড়" className={inputCls} /></Field>
                  </ActionForm>
                </section>
              </div>

              <section className={panelCard}>
                <h2 className="mb-2 text-base font-extrabold">সেট করা ফি কাঠামো ({structures.length})</h2>
                <ul className="grid gap-2 text-sm">
                  {structures.map((s) => (
                    <li key={s.id} className="flex items-center justify-between rounded-lg border border-[#E8D49A] bg-white p-3">
                      <span><b>{nm(classes?.find((c) => c.id === s.class_id))}</b> · {s.name} ({KIND_BN[s.kind]}) — <b>{bn(s.amount)} ৳</b></span>
                      <form action={toggleFeeStructureAction}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="active" value={s.is_active ? "false" : "true"} />
                        <button className="text-xs font-bold underline">{s.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"}</button>
                      </form>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}

          {tab === "cashbook" && (
            <div className="grid gap-6 md:grid-cols-[1fr_1.4fr]">
              <section className={panelCard}>
                <h2 className="text-lg font-extrabold">নতুন আয় বা ব্যয় লিখুন</h2>
                <ActionForm action={addLedgerEntryAction} submit="খাতায় যোগ করুন" className="mt-3 grid gap-3">
                  <Field label="তারিখ"><input name="onDate" type="date" defaultValue={today} required className={inputCls} /></Field>
                  <Field label="ধরন">
                    <select name="kind" className={inputCls}><option value="expense">ব্যয় / খরচ</option><option value="income">আয়</option></select>
                  </Field>
                  <Field label="খাত / শিরোনাম *"><input name="category" required placeholder="যেমন: বিদ্যুৎ বিল, চক-ডাস্টার, অনুদান" className={inputCls} /></Field>
                  <Field label="টাকার পরিমাণ *"><input name="amount" type="number" min="1" required className={inputCls} /></Field>
                  <Field label="বিস্তারিত (ঐচ্ছিক)"><input name="description" className={inputCls} /></Field>
                </ActionForm>
              </section>

              <section className={panelCard}>
                <h2 className="mb-3 text-lg font-extrabold">দৈনিক ক্যাশবুক (সাম্প্রতিক ১০০টি)</h2>
                <div className="overflow-x-auto">
                  <table className="w-full bg-white text-sm">
                    <thead>
                      <tr>
                        <th className="border p-2 text-left">তারিখ</th>
                        <th className="border p-2 text-left">খাত ও বিবরণ</th>
                        <th className="border p-2 text-right">আয়</th>
                        <th className="border p-2 text-right">ব্যয়</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ledger.map((l) => (
                        <tr key={l.id}>
                          <td className="border p-2 text-xs">{bn(l.on_date)}</td>
                          <td className="border p-2"><b>{l.category}</b>{l.description && <span className="block text-xs text-muted">{l.description}</span>}</td>
                          <td className="border p-2 text-right font-bold text-[#8A6410]">{l.kind === "income" ? `${bn(l.amount)} ৳` : "—"}</td>
                          <td className="border p-2 text-right font-bold text-danger">{l.kind === "expense" ? `${bn(l.amount)} ৳` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {tab === "salary" && (
            <div className="grid gap-6 md:grid-cols-[1fr_1.4fr]">
              <section className={panelCard}>
                <h2 className="text-lg font-extrabold">শিক্ষক / কর্মচারী বেতন শিট তৈরি</h2>
                <ActionForm action={createSalaryAction} submit="বেতন শিট যোগ করুন" className="mt-3 grid gap-3">
                  <Field label="মাস (YYYY-MM) *"><input name="month" defaultValue={currentMonth} pattern="\d{4}-\d{2}" required className={inputCls} /></Field>
                  <Field label="শিক্ষক (তালিকা থেকে বা নিচে নাম লিখুন)">
                    <select name="teacherId" className={inputCls}>
                      <option value="">অন্যান্য কর্মচারী</option>
                      {teachers?.map((t) => <option key={t.id} value={t.id}>{(t.profiles as unknown as { full_name: string })?.full_name}</option>)}
                    </select>
                  </Field>
                  <Field label="নাম *"><input name="staffName" required placeholder="কর্মচারী বা শিক্ষকের নাম" className={inputCls} /></Field>
                  <Field label="পদবি"><input name="designation" placeholder="সহকারী শিক্ষক / দপ্তরি" className={inputCls} /></Field>
                  <Field label="মূল বেতন *"><input name="basic" type="number" min="0" required defaultValue={10000} className={inputCls} /></Field>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="বোনাস / ভাতা"><input name="bonus" type="number" min="0" defaultValue={0} className={inputCls} /></Field>
                    <Field label="কর্তন"><input name="deduction" type="number" min="0" defaultValue={0} className={inputCls} /></Field>
                  </div>
                </ActionForm>
              </section>

              <section className={panelCard}>
                <h2 className="mb-3 text-lg font-extrabold">বেতন তালিকা</h2>
                <div className="grid gap-2">
                  {salaries.map((sal) => (
                    <div key={sal.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8D49A] bg-white p-3 text-sm">
                      <div>
                        <p className="font-bold">{sal.staff_name} {sal.designation ? `(${sal.designation})` : ""}</p>
                        <p className="text-xs text-muted">মাস: {sal.month} · নিট বেতন: <b>{bn(sal.net_amount)} ৳</b></p>
                      </div>
                      {sal.status === "paid" ? (
                        <span className="rounded-full bg-[#FBE9B0] px-3 py-1 text-xs font-bold text-[#6B4E0E]">পরিশোধিত ({bn(sal.paid_on ?? "")})</span>
                      ) : (
                        <form action={paySalaryAction} className="flex items-center gap-2">
                          <input type="hidden" name="salaryId" value={sal.id} />
                          <input type="hidden" name="paidOn" value={today} />
                          <select name="method" className="h-8 border border-[#D9C58F] px-2 text-xs">
                            <option value="cash">নগদ</option>
                            <option value="bkash">বিকাশ</option>
                            <option value="bank">ব্যাংক</option>
                          </select>
                          <button className="h-8 rounded bg-[#111111] px-3 text-xs font-bold text-[#F2C230]">পরিশোধ করুন</button>
                        </form>
                      )}
                    </div>
                  ))}
                  {salaries.length === 0 && <p className="text-sm text-muted">এখনো কোনো বেতন শিট তৈরি হয়নি।</p>}
                </div>
              </section>
            </div>
          )}
        </>
      )}
    </main>
  );
}
