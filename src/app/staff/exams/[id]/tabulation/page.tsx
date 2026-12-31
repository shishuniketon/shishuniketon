export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { SCHOOL } from "@/lib/school";
import { getSystemConfig } from "@/lib/site/school-config";
import { getSiteSettings } from "@/lib/site/settings";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "টেবুলেশন শিট" };

const bn = (n: number | string | null | undefined) => (n == null ? "—" : String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]));
const STATUS: Record<string, string> = { pass: "উত্তীর্ণ", fail: "অনুত্তীর্ণ", incomplete: "অসম্পূর্ণ", withheld: "স্থগিত" };

interface Row {
  status: string;
  total_marks: number | null;
  percent: number | null;
  gpa: number | null;
  class_position: number | null;
  section_position: number | null;
  enrollments: { roll: number; section_id: string; class_id: string; students: { name: string; name_bn: string | null }; sections: { name: string; name_bn: string | null }; classes: { name: string; name_bn: string | null } };
  result_subjects: { total: number | null; grade: string | null; passed: boolean | null; absent: boolean; subjects: { id: string; name: string; name_bn: string | null; display_order: number } }[];
}

/** Class tabulation sheet: one row per student, one column per subject, with a class-average row. Admin only. */
export default async function TabulationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole(ADMIN_ROLES);
  const { id } = await params;
  const { class: classId } = await searchParams;
  const db = supabaseAdmin();
  const [{ data: exam }, cfg, settings] = await Promise.all([
    db.from("exams").select("id, name, name_bn, status").eq("id", id).maybeSingle(),
    getSystemConfig(),
    getSiteSettings(),
  ]);
  if (!exam) notFound();

  const { data } = await db
    .from("results")
    .select(
      "status, total_marks, percent, gpa, class_position, section_position, enrollments!inner ( roll, section_id, class_id, students ( name, name_bn ), sections ( name, name_bn ), classes ( name, name_bn ) ), result_subjects ( total, grade, passed, absent, subjects ( id, name, name_bn, display_order ) )",
    )
    .eq("exam_id", id);
  const all = (data ?? []) as unknown as Row[];

  const classes = [...new Map(all.map((r) => [r.enrollments.class_id, r.enrollments.classes.name_bn || r.enrollments.classes.name])).entries()];
  const picked = typeof classId === "string" ? classId : classes[0]?.[0];
  const rows = all
    .filter((r) => r.enrollments.class_id === picked)
    .sort((a, b) => (a.class_position ?? 1e9) - (b.class_position ?? 1e9) || a.enrollments.roll - b.enrollments.roll);

  const subjects = [...new Map(rows.flatMap((r) => r.result_subjects).map((x) => [x.subjects.id, x.subjects])).values()].sort((a, b) => a.display_order - b.display_order);
  const avg = (sid: string) => {
    const v = rows.map((r) => r.result_subjects.find((x) => x.subjects.id === sid)).filter((x) => x && x.total != null && !x.absent).map((x) => Number(x!.total));
    return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : null;
  };
  const passed = rows.filter((r) => r.status === "pass").length;
  const th = "border border-[#8A6410] bg-[#F2DA94] px-2 py-1.5 text-center font-bold";
  const td = "border border-[#8A6410] px-2 py-1 text-center";

  return (
    <main className="max-w-full">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={`/staff/exams/${id}`} className="text-sm underline">← পরীক্ষা ব্যবস্থাপনা</Link>
          <h1 className="mt-1 text-2xl font-extrabold">টেবুলেশন শিট</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {classes.map(([cid, name]) => (
            <Link key={cid} href={`/staff/exams/${id}/tabulation?class=${cid}`} className={`rounded-lg border px-3 py-1.5 text-sm font-bold ${cid === picked ? "border-[#111111] bg-[#111111] text-[#F2C230]" : "border-[#C8961E] hover:bg-[#F2DA94]"}`}>{name}</Link>
          ))}
          <PrintButton />
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#D9B25A] p-8 text-center text-muted">
          এই পরীক্ষার ফলাফল এখনো গণনা হয়নি। পরীক্ষা অনুমোদনের পর টেবুলেশন শিট তৈরি হবে।
        </p>
      ) : (
        <section className="sheet relative overflow-x-auto bg-white p-4 text-[12px] [-webkit-print-color-adjust:exact] [print-color-adjust:exact]">
          {settings.logo && (
            <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={settings.logo} alt="" className="h-64 w-64 object-contain opacity-[0.06]" />
            </div>
          )}
          <header className="relative mb-3 flex items-center justify-center gap-3 border-b-2 border-[#C8961E] pb-2 text-center">
            {settings.logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={settings.logo} alt={cfg.schoolNameBn || SCHOOL.name} className="h-12 w-12 object-contain" />
            )}
            <div>
              <h2 className="text-xl font-extrabold">{cfg.schoolNameBn || SCHOOL.name}</h2>
              <p className="font-bold">{exam.name_bn || exam.name} · টেবুলেশন শিট</p>
              <p className="text-[11px] text-[#4A4535]">শ্রেণি: {classes.find(([c]) => c === picked)?.[1]} · মোট {bn(rows.length)} জন · উত্তীর্ণ {bn(passed)} জন · পাসের হার {bn(((passed / rows.length) * 100).toFixed(1))}%</p>
            </div>
          </header>
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>অবস্থান</th>
                <th className={th}>রোল</th>
                <th className={`${th} text-left`}>নাম</th>
                <th className={th}>শাখা</th>
                {subjects.map((s) => <th key={s.id} className={th}>{s.name_bn || s.name}</th>)}
                <th className={th}>মোট</th>
                <th className={th}>%</th>
                <th className={th}>জিপিএ</th>
                <th className={th}>ফলাফল</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.enrollments.section_id}-${r.enrollments.roll}`} className={i % 2 ? "bg-[#FDF9EC]" : ""}>
                  <td className={td}>{r.status === "pass" || r.status === "fail" ? bn(r.class_position) : "—"}</td>
                  <td className={td}>{bn(r.enrollments.roll)}</td>
                  <td className={`${td} text-left font-semibold`}>{r.enrollments.students.name_bn || r.enrollments.students.name}</td>
                  <td className={td}>{r.enrollments.sections.name_bn || r.enrollments.sections.name}</td>
                  {subjects.map((s) => {
                    const x = r.result_subjects.find((y) => y.subjects.id === s.id);
                    return (
                      <td key={s.id} className={`${td} ${x?.passed === false ? "font-bold text-danger" : ""}`}>
                        {!x ? "—" : x.absent && !x.total ? "অনু." : `${bn(x.total)}${x.grade ? ` (${x.grade})` : ""}`}
                      </td>
                    );
                  })}
                  <td className={`${td} font-bold`}>{bn(r.total_marks)}</td>
                  <td className={td}>{r.percent == null ? "—" : bn(Number(r.percent).toFixed(1))}</td>
                  <td className={`${td} font-bold`}>{r.gpa == null ? "—" : bn(Number(r.gpa).toFixed(2))}</td>
                  <td className={`${td} font-bold ${r.status === "fail" ? "text-danger" : ""}`}>{STATUS[r.status]}</td>
                </tr>
              ))}
              <tr className="bg-[#F2DA94] font-bold">
                <td className={td} colSpan={4}>বিষয়ভিত্তিক ক্লাস গড়</td>
                {subjects.map((s) => <td key={s.id} className={td}>{bn(avg(s.id))}</td>)}
                <td className={td} colSpan={4} />
              </tr>
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}
