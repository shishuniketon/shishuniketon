export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { MarksheetView } from "@/components/marksheet";
import { PrintButton } from "@/components/print-button";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { findExamMarksheets } from "@/lib/results/public";
import { SCHOOL, siteUrl } from "@/lib/school";
import { getSystemConfig } from "@/lib/site/school-config";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "সব মার্কশিট একসাথে প্রিন্ট" };

export default async function BulkMarksheetsPage({ params, searchParams }: PageProps<"/staff/exams/[id]/marksheets">) {
  await requireRole(ADMIN_ROLES);
  const { id } = await params;
  const q = await searchParams;
  const db = supabaseAdmin();
  const [{ data: exam }, { data: examClasses }, cfg] = await Promise.all([
    db.from("exams").select("id, name, name_bn").eq("id", id).maybeSingle(),
    db.from("exam_classes").select("class_id, classes ( name, name_bn )").eq("exam_id", id),
    getSystemConfig(),
  ]);
  if (!exam) notFound();

  const classes = (examClasses ?? []) as unknown as { class_id: string; classes: { name: string; name_bn: string | null } }[];
  const pickedClass = typeof q.class === "string" ? q.class : classes[0]?.class_id;
  const sheets = await findExamMarksheets(id, pickedClass);

  return (
    <main className="grid max-w-full gap-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D9B25A] bg-[#FDF9EC] p-4">
        <div>
          <Link href={`/staff/exams/${id}`} className="text-sm font-bold text-[#6B4E0E] underline">← পরীক্ষা ব্যবস্থাপনা</Link>
          <h1 className="mt-1 text-xl font-extrabold">সব মার্কশিট একসাথে ({exam.name_bn || exam.name})</h1>
          <p className="text-xs text-muted">প্রিন্ট বা ‘Save as PDF’ করলে প্রতিটি শিক্ষার্থীর মার্কশিট আলাদা A4 পৃষ্ঠায় বের হবে।</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {classes.map((c) => (
            <Link
              key={c.class_id}
              href={`/staff/exams/${id}/marksheets?class=${c.class_id}`}
              className={`rounded-lg border px-3 py-1.5 text-sm font-bold ${c.class_id === pickedClass ? "border-[#111111] bg-[#111111] text-[#F2C230]" : "border-[#C8961E] bg-white"}`}
            >
              {c.classes.name_bn || c.classes.name}
            </Link>
          ))}
          <PrintButton />
        </div>
      </div>

      {sheets.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#D9B25A] p-8 text-center text-muted">এই শ্রেণির ফলাফল এখনো গণনা হয়নি।</p>
      ) : (
        <div className="grid gap-8 print:block print:gap-0">
          {sheets.map((sheet) => (
            <div key={sheet.token} className="break-after-page last:break-after-auto print:mb-0">
              <MarksheetView
                sheet={sheet}
                school={{ name: cfg.schoolNameBn || SCHOOL.name, eiin: cfg.eiin || SCHOOL.eiin, address: cfg.addressBn || SCHOOL.address }}
                verifyUrl={`${siteUrl()}/verify/${sheet.token}`}
              />
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
