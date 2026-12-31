export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { getSystemConfig } from "@/lib/site/school-config";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "ফি রসিদ" };

const bn = (n: number | string | null | undefined) => (n == null ? "—" : String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]));
const METHOD: Record<string, string> = { cash: "নগদ (Cash)", bkash: "বিকাশ", nagad: "নগদ (Nagad)", bank: "ব্যাংক" };

export default async function FeeReceiptPage({ params }: PageProps<"/staff/fees/receipt/[id]">) {
  await requireRole(ADMIN_ROLES);
  const { id } = await params;
  const db = supabaseAdmin();
  const [cfg, { data: pay }] = await Promise.all([
    getSystemConfig(),
    db
      .from("payments")
      .select(
        "id, receipt_no, amount, method, paid_on, fee_invoices ( title, amount, discount, status, enrollments ( roll, classes ( name, name_bn ), sections ( name, name_bn ), students ( name, name_bn, student_code, father_name ) ) )",
      )
      .eq("id", id)
      .maybeSingle(),
  ]);
  if (!pay) notFound();

  const inv = pay.fee_invoices as unknown as {
    title: string;
    amount: number;
    discount: number;
    status: string;
    enrollments: {
      roll: number;
      classes: { name: string; name_bn: string | null };
      sections: { name: string; name_bn: string | null };
      students: { name: string; name_bn: string | null; student_code: string; father_name: string | null };
    };
  };
  const stu = inv.enrollments.students;

  return (
    <main className="mx-auto max-w-xl">
      <div className="no-print mb-4 flex items-center justify-between">
        <Link href="/staff/fees" className="text-sm font-bold text-[#6B4E0E] underline">← ফি ও হিসাব</Link>
        <PrintButton />
      </div>

      <article className="sheet border-2 border-[#C8961E] bg-white p-6 text-sm shadow">
        <header className="border-b-2 border-[#111111] pb-3 text-center">
          <h1 className="text-2xl font-extrabold">{cfg.schoolNameBn}</h1>
          <p className="text-xs text-[#4A4535]">{cfg.addressBn} · EIIN: {bn(cfg.eiin)}</p>
          <p className="mt-2 inline-block rounded bg-[#111111] px-4 py-1 text-xs font-bold text-[#F2C230]">বেতন / ফি জমার রসিদ</p>
        </header>

        <dl className="mt-4 grid grid-cols-2 gap-y-2 border-b border-line pb-4">
          <div><dt className="text-xs text-muted">রসিদ নম্বর</dt><dd className="font-bold">{pay.receipt_no}</dd></div>
          <div><dt className="text-xs text-muted">তারিখ</dt><dd className="font-bold">{bn(pay.paid_on)}</dd></div>
          <div><dt className="text-xs text-muted">শিক্ষার্থীর নাম</dt><dd className="font-bold">{stu.name_bn || stu.name}</dd></div>
          <div><dt className="text-xs text-muted">শ্রেণি ও রোল</dt><dd className="font-bold">{inv.enrollments.classes.name_bn || inv.enrollments.classes.name} · শাখা {inv.enrollments.sections.name_bn || inv.enrollments.sections.name} · রোল {bn(inv.enrollments.roll)}</dd></div>
          <div><dt className="text-xs text-muted">শিক্ষার্থী আইডি</dt><dd>{bn(stu.student_code)}</dd></div>
          <div><dt className="text-xs text-muted">মাধ্যম</dt><dd>{METHOD[pay.method] ?? pay.method}</dd></div>
        </dl>

        <table className="mt-4 w-full border-collapse">
          <thead>
            <tr className="bg-[#FDF9EC]">
              <th className="border border-line p-2 text-left">বিবরণ</th>
              <th className="border border-line p-2 text-right">টাকা</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-line p-2">{inv.title} (মোট {bn(inv.amount)} − ছাড় {bn(inv.discount)})</td>
              <td className="border border-line p-2 text-right font-bold">{bn(pay.amount)} টাকা</td>
            </tr>
          </tbody>
        </table>

        <footer className="mt-8 flex items-end justify-between text-xs">
          <p className="text-muted">কম্পিউটার কর্তৃক প্রস্তুত রসিদ</p>
          <p className="w-36 border-t border-ink pt-1 text-center">আদায়কারীর স্বাক্ষর</p>
        </footer>
      </article>
    </main>
  );
}
