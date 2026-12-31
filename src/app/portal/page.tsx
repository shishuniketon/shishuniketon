export const instant = false;

import { AlertCircle, CheckCircle2, Users } from "lucide-react";
import Link from "next/link";
import { ActionForm, Field, inputCls } from "@/components/action-form";
import { goldCard } from "@/components/result-ui";
import { requireRole } from "@/lib/auth/session";
import { DAYS_BN, listRoutines } from "@/lib/services/routines";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";
import { portalLeaveRequestAction } from "./actions";

export const metadata = { title: "আমার পোর্টাল" };

const bn = (v: number | string | null | undefined) =>
  v == null ? "—" : String(v).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
const PART_LABEL: Record<string, string> = { mcq: "MCQ", cq: "CQ", practical: "ব্যব.", viva: "মৌ.", total: "মোট" };

interface PortalSubjectResult {
  subject_id: string;
  total: number | null;
  full_marks: number | null;
  grade: string | null;
  gp: number | null;
  passed: boolean | null;
  absent: boolean;
  missing: boolean;
  subjects: { id: string; name: string; name_bn: string | null; display_order: number | null } | null;
}

interface Row {
  id: string;
  student_id: string;
  roll: number;
  class_id: string;
  section_id: string;
  session_id: string;
  academic_sessions: { id: string; name: string; is_current: boolean } | null;
  students: { id: string; name: string; name_bn: string | null; student_code: string };
  classes: { name: string; name_bn: string | null };
  sections: { name: string; name_bn: string | null };
  results: {
    id: string;
    exam_id: string;
    status: string;
    total_marks: number | null;
    full_marks: number | null;
    gpa: number | null;
    grade: string | null;
    percent: number | null;
    class_position: number | null;
    section_position: number | null;
    published_at: string | null;
    verify_token: string;
    exams: { name: string; name_bn: string | null };
    result_subjects: PortalSubjectResult[];
  }[];
}

/** Percent per published exam, oldest to newest. Plain SVG, no chart library. */
function ProgressChart({ points }: { points: { label: string; percent: number }[] }) {
  if (points.length < 2) return null;
  const W = 320, H = 120, pad = 18;
  const x = (i: number) => pad + (i * (W - pad * 2)) / (points.length - 1);
  const y = (p: number) => H - pad - (Math.min(100, Math.max(0, p)) / 100) * (H - pad * 2);
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.percent).toFixed(1)}`).join(" ");
  return (
    <figure className="mt-2">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="উন্নতির চার্ট" className="w-full max-w-md rounded-xl border border-[#E8D49A] bg-white">
        {[0, 50, 100].map((g) => <line key={g} x1={pad} x2={W - pad} y1={y(g)} y2={y(g)} stroke="#E8D49A" strokeDasharray="3 3" />)}
        <path d={d} fill="none" stroke="#C8961E" strokeWidth="2.5" strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.percent)} r="4" fill="#111111" />
            <text x={x(i)} y={y(p.percent) - 8} textAnchor="middle" fontSize="9" fontWeight="700" fill="#111111">{p.percent.toFixed(0)}%</text>
          </g>
        ))}
      </svg>
      <figcaption className="mt-1 flex justify-between text-xs text-muted">{points.map((p, i) => <span key={i}>{p.label}</span>)}</figcaption>
    </figure>
  );
}

/**
 * Every query here runs as the signed-in user, so row-level security decides what appears:
 * a guardian sees all linked children (1, 2, 3...) across all academic years, their dues by year, and published results.
 */
export default async function PortalHome() {
  const s = await requireRole(["student", "guardian"]);
  const db = await supabaseServer();

  const { data } = await db
    .from("enrollments")
    .select(
      "id, student_id, roll, class_id, section_id, session_id, academic_sessions ( id, name, is_current ), students ( id, name, name_bn, student_code ), classes ( name, name_bn ), sections ( name, name_bn ), results ( id, exam_id, status, total_marks, full_marks, gpa, grade, percent, class_position, section_position, published_at, verify_token, exams ( name, name_bn ), result_subjects ( subject_id, total, full_marks, grade, gp, passed, absent, missing, subjects ( id, name, name_bn, display_order ) ) )",
    )
    .eq("is_active", true);
  const allEnrollments = (data ?? []) as unknown as Row[];
  const ids = allEnrollments.map((r) => r.id);

  const [att, inv, routines, myLeave, compMarks] = await Promise.all([
    ids.length ? db.from("attendance").select("enrollment_id, status").in("enrollment_id", ids).then((r) => (r.error ? [] : (r.data ?? [])), () => []) : [],
    ids.length
      ? db
          .from("fee_invoices")
          .select("enrollment_id, title, amount, discount, status, due_on, payments ( receipt_no, amount, paid_on )")
          .in("enrollment_id", ids)
          .neq("status", "cancelled")
          .then((r) => (r.error ? [] : (r.data ?? [])), () => [])
      : [],
    allEnrollments.length ? listRoutines(supabaseAdmin(), { publishedOnly: true }) : Promise.resolve([]),
    db
      .from("change_requests")
      .select("id, status, reason, review_note, created_at")
      .eq("requester_id", s.userId)
      .order("created_at", { ascending: false })
      .limit(10)
      .then((r) => (r.error ? [] : (r.data ?? [])), () => []),
    ids.length
      ? db
          .from("mark_entries")
          .select("exam_id, enrollment_id, subject_id, marks, status, subject_components ( kind, display_order )")
          .in("enrollment_id", ids)
          .then((r) => (r.error ? [] : (r.data ?? [])), () => [])
      : [],
  ]);

  const partsByKey = new Map<string, { kind: string; marks: number | null; absent: boolean; order: number }[]>();
  for (const m of compMarks as unknown as {
    exam_id: string;
    enrollment_id: string;
    subject_id: string;
    marks: number | null;
    status: string;
    subject_components: { kind: string; display_order: number | null } | null;
  }[]) {
    const k = `${m.exam_id}|${m.enrollment_id}|${m.subject_id}`;
    const arr = partsByKey.get(k) ?? [];
    arr.push({
      kind: String(m.subject_components?.kind ?? "total"),
      marks: m.marks == null ? null : Number(m.marks),
      absent: m.status === "absent",
      order: m.subject_components?.display_order ?? 0,
    });
    partsByKey.set(k, arr);
  }
  for (const arr of partsByKey.values()) arr.sort((a, b) => a.order - b.order);

  const attendance = att as { enrollment_id: string; status: string }[];
  const invoices = inv as unknown as {
    enrollment_id: string;
    title: string;
    amount: number;
    discount: number;
    status: string;
    due_on: string | null;
    payments: { receipt_no: string; amount: number; paid_on: string }[];
  }[];

  if (allEnrollments.length === 0) return <p className="max-w-xl">এই অ্যাকাউন্টের সাথে কোনো শিক্ষার্থী যুক্ত নেই। অফিসে যোগাযোগ করুন।</p>;

  // Group enrollments by child (student_id) so promoted children have one unified card spanning all academic years.
  const childMap = new Map<string, Row[]>();
  for (const e of allEnrollments) {
    const arr = childMap.get(e.student_id) ?? [];
    arr.push(e);
    childMap.set(e.student_id, arr);
  }

  const children = [...childMap.entries()].map(([studentId, enrs]) => {
    const sortedEnrs = [...enrs].sort(
      (a, b) => Number(!!b.academic_sessions?.is_current) - Number(!!a.academic_sessions?.is_current) || (b.academic_sessions?.name ?? "").localeCompare(a.academic_sessions?.name ?? ""),
    );
    const primary = sortedEnrs[0];
    const enrIds = sortedEnrs.map((x) => x.id);
    const sessionByEnr = new Map(sortedEnrs.map((x) => [x.id, x.academic_sessions?.name ?? "—"]));

    const mineAtt = attendance.filter((a) => enrIds.includes(a.enrollment_id));
    const absent = mineAtt.filter((a) => a.status === "absent").length;

    const myInv = invoices
      .filter((i) => enrIds.includes(i.enrollment_id))
      .map((i) => {
        const paid = (i.payments ?? []).reduce((sum, p) => sum + Number(p.amount || 0), 0);
        const due = Math.max(0, Number(i.amount || 0) - Number(i.discount || 0) - paid);
        return { ...i, sessionName: sessionByEnr.get(i.enrollment_id) ?? "—", paid, due };
      });
    const dueInvoices = myInv.filter((i) => i.status !== "paid" && i.due > 0);
    const totalDue = dueInvoices.reduce((sum, i) => sum + i.due, 0);

    const dueByYearMap = new Map<string, { year: string; amount: number; items: typeof dueInvoices }>();
    for (const dInv of dueInvoices) {
      const cur = dueByYearMap.get(dInv.sessionName) ?? { year: dInv.sessionName, amount: 0, items: [] };
      cur.amount += dInv.due;
      cur.items.push(dInv);
      dueByYearMap.set(dInv.sessionName, cur);
    }
    const dueByYear = [...dueByYearMap.values()].sort((a, b) => a.year.localeCompare(b.year));

    const paidReceipts = myInv.flatMap((i) => i.payments.map((p) => ({ year: i.sessionName, title: i.title, ...p })));

    const allResults = sortedEnrs.flatMap((e) =>
      e.results.map((r) => ({
        ...r,
        enrollmentId: e.id,
        year: e.academic_sessions?.name ?? "—",
        className: e.classes.name_bn || e.classes.name,
        hasSection: e.sections.name !== "__none__",
      })),
    );
    const myRoutines = routines.filter((rt) => rt.class_id === primary.class_id && (!rt.section_id || rt.section_id === primary.section_id));

    return {
      studentId,
      student: primary.students,
      primary,
      enrollments: sortedEnrs,
      mineAtt,
      absent,
      dueInvoices,
      totalDue,
      dueByYear,
      paidReceipts,
      allResults,
      myRoutines,
    };
  });

  const dayLabel = (k: string | null) => DAYS_BN.find((x) => x.key === k)?.label ?? k ?? "";
  const totalFamilyDue = children.reduce((sum, c) => sum + c.totalDue, 0);

  return (
    <main className="grid max-w-5xl gap-6">
      {/* Family Overview Header (shows all linked children 1, 2, 3... with roll, class, year & year-wise due status) */}
      <section className="rounded-2xl border-2 border-[#C8961E] bg-[#111111] p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold text-[#E3BC5C]">
              <Users size={15} /> {s.role === "guardian" ? "অভিভাবক পোর্টাল · পারিবারিক সারসংক্ষেপ" : "শিক্ষার্থী পোর্টাল"}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#F2C230]">
              {s.fullName} ({bn(children.length)} জন শিক্ষার্থী যুক্ত)
            </h1>
          </div>
          <div className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-right">
            <p className="text-xs text-white/75">মোট বকেয়া</p>
            <p className={`text-lg font-extrabold ${totalFamilyDue > 0 ? "text-[#FCA5A5]" : "text-[#86EFAC]"}`}>
              {totalFamilyDue > 0 ? `${bn(totalFamilyDue)} টাকা` : "কোনো বকেয়া নেই ✓"}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {children.map((c) => (
            <a
              key={c.studentId}
              href={`#student-${c.studentId}`}
              className="block rounded-xl border border-white/15 bg-white/5 p-3.5 transition-colors hover:border-[#F2C230] hover:bg-white/10"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-base font-extrabold text-[#F2C230]">{c.student.name_bn || c.student.name}</p>
                <span className="rounded bg-white/15 px-2 py-0.5 text-[11px] font-bold">রোল {bn(c.primary.roll)}</span>
              </div>
              <p className="mt-1 text-xs text-white/80">
                {c.primary.academic_sessions?.name ?? "—"} · {c.primary.classes.name_bn || c.primary.classes.name}
                {c.primary.sections.name !== "__none__" ? ` (${c.primary.sections.name_bn || c.primary.sections.name})` : ""} · আইডি:{" "}
                {c.student.student_code}
              </p>
              <div className="mt-2.5 text-xs">
                {c.dueByYear.length > 0 ? (
                  <span className="inline-flex items-center gap-1 font-bold text-[#FCA5A5]">
                    <AlertCircle size={13} /> বকেয়া: {c.dueByYear.map((y) => `${y.year} (${bn(y.amount)}৳)`).join(", ")}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-bold text-[#86EFAC]">
                    <CheckCircle2 size={13} /> সকল বছর পরিশোধিত
                  </span>
                )}
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* Detailed per-child sections */}
      {children.map((c) => (
        <section id={`student-${c.studentId}`} key={c.studentId} className={`${goldCard} p-6`}>
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D9B25A]/60 pb-4">
            <div>
              <h2 className="text-xl font-extrabold text-[#111111]">
                {c.student.name_bn || c.student.name}
                {c.student.name_bn && <span className="ml-2 text-sm font-medium text-[#6B4E0E]">({c.student.name})</span>}
              </h2>
              <p className="mt-0.5 text-sm text-[#4A4535]">
                আইডি: <b>{c.student.student_code}</b> · চলতি শ্রেণি: <b>{c.primary.classes.name_bn || c.primary.classes.name}</b>
                {c.primary.sections.name !== "__none__" && (
                  <>
                    {" "}
                    · শাখা <b>{c.primary.sections.name_bn || c.primary.sections.name}</b>
                  </>
                )}{" "}
                · রোল <b>{bn(c.primary.roll)}</b> ({c.primary.academic_sessions?.name})
              </p>
              {c.enrollments.length > 1 && (
                <p className="mt-1 text-xs text-muted">
                  পূর্বের ও সকল শিক্ষাবর্ষ: {c.enrollments.map((e) => `${e.academic_sessions?.name} (${e.classes.name_bn || e.classes.name}, রোল ${bn(e.roll)})`).join(" · ")}
                </p>
              )}
            </div>
            <div className="rounded-xl bg-white px-4 py-2 text-right ring-1 ring-[#D9B25A]">
              <p className="text-[11px] font-bold text-muted">মোট বকেয়া</p>
              <p className={`text-base font-extrabold ${c.totalDue > 0 ? "text-danger" : "text-[#137333]"}`}>
                {c.totalDue > 0 ? `${bn(c.totalDue)} টাকা` : "বকেয়া নেই ✓"}
              </p>
            </div>
          </div>

          {/* Year-wise Fees */}
          <h3 className="mt-5 text-base font-extrabold text-[#111111]">বকেয়া ফি (শিক্ষাবর্ষ অনুযায়ী) ও পরিশোধের ইতিহাস</h3>
          {c.dueByYear.length === 0 ? (
            <p className="mt-1 text-sm font-semibold text-[#137333]">এই শিক্ষার্থীর কোনো শিক্ষাবর্ষেই বকেয়া নেই ✓</p>
          ) : (
            <div className="mt-2 grid gap-2.5">
              {c.dueByYear.map((yr) => (
                <div key={yr.year} className="rounded-xl border border-danger/30 bg-[#FBEDED] p-3.5 text-sm">
                  <p className="font-extrabold text-danger">
                    শিক্ষাবর্ষ {yr.year} — মোট বকেয়া {bn(yr.amount)} টাকা
                  </p>
                  <ul className="mt-1.5 grid gap-1 text-xs text-[#3B2A2A]">
                    {yr.items.map((item, idx) => (
                      <li key={idx}>
                        • {item.title}: <b>{bn(item.due)} টাকা</b> বাকি
                        {item.paid > 0 && ` (আগে জমা: ${bn(item.paid)} টাকা)`}
                        {item.due_on ? ` · শেষ তারিখ: ${item.due_on}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {c.paidReceipts.length > 0 && (
            <ul className="mt-2 grid gap-1 text-xs text-muted">
              {c.paidReceipts.map((p) => (
                <li key={p.receipt_no}>
                  পরিশোধিত ({p.year}): {p.title} · {bn(p.amount)} টাকা · রসিদ নং {p.receipt_no} ({p.paid_on})
                </li>
              ))}
            </ul>
          )}

          {/* Results */}
          <h3 className="mt-5 text-base font-extrabold text-[#111111]">ফলাফল</h3>
          <ProgressChart
            points={[...c.allResults]
              .filter((x) => (x.status === "pass" || x.status === "fail") && x.percent != null)
              .sort((a, b) => (a.published_at ?? "").localeCompare(b.published_at ?? ""))
              .map((x) => ({ label: `${x.exams.name_bn || x.exams.name} (${x.year})`, percent: Number(x.percent) }))}
          />
          {c.allResults.length === 0 ? (
            <p className="mt-1 text-sm text-muted">কোনো প্রকাশিত ফলাফল নেই।</p>
          ) : (
            <div className="mt-3 grid gap-4">
              {[...c.allResults]
                .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""))
                .map((x) => {
                  const isWithheld = x.status === "withheld";
                  const subs = [...(x.result_subjects ?? [])].sort(
                    (a, b) => (a.subjects?.display_order ?? 0) - (b.subjects?.display_order ?? 0),
                  );
                  const gotSum = subs.reduce((s, r) => s + (r.total == null ? 0 : Number(r.total)), 0);
                  const fullSum = subs.reduce((s, r) => s + (r.full_marks == null ? 0 : Number(r.full_marks)), 0);
                  const totalDisplay = x.total_marks != null ? Number(x.total_marks) : subs.length ? gotSum : null;
                  const fullDisplay = x.full_marks != null ? Number(x.full_marks) : subs.length ? fullSum : null;

                  return (
                    <div key={x.id} className="rounded-xl border border-[#D9B25A] bg-white p-4 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAD9] pb-3">
                        <div>
                          <p className="text-base font-extrabold text-[#111111]">
                            {x.exams.name_bn || x.exams.name} ({x.year} · {x.className})
                          </p>
                          <p className="mt-0.5 text-xs font-bold">
                            {x.status === "pass" && <span className="text-[#137333]">ফলাফল: উত্তীর্ণ ✓</span>}
                            {x.status === "fail" && <span className="text-danger">ফলাফল: অনুত্তীর্ণ</span>}
                            {x.status === "incomplete" && <span className="text-[#8A6410]">ফলাফল: অসম্পূর্ণ</span>}
                            {isWithheld && <span className="text-danger">ফলাফল স্থগিত</span>}
                          </p>
                        </div>
                        <Link
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#111111] px-3.5 text-xs font-bold text-[#F2C230] hover:bg-[#2A2A25]"
                          href={`/results/${x.exam_id}/${x.verify_token}`}
                        >
                          মার্কশিট ও PDF ডাউনলোড →
                        </Link>
                      </div>

                      {!isWithheld && (
                        <>
                          {/* Summary Metrics Strip: Total Marks, Total GPA, Grade, Merit Position */}
                          <div className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                            <div className="rounded-lg border border-[#E8D49A] bg-[#FDF9EC] p-2">
                              <p className="text-[11px] font-bold text-[#6B4E0E]">মোট মার্ক</p>
                              <p className="text-base font-extrabold text-[#111111]">
                                {totalDisplay != null ? bn(totalDisplay) : "—"}
                                {fullDisplay != null && fullDisplay > 0 ? (
                                  <span className="text-xs font-semibold text-muted"> / {bn(fullDisplay)}</span>
                                ) : null}
                              </p>
                            </div>
                            <div className="rounded-lg border border-[#E8D49A] bg-[#FDF9EC] p-2">
                              <p className="text-[11px] font-bold text-[#6B4E0E]">মোট জিপিএ (GPA)</p>
                              <p className="text-base font-extrabold text-[#111111]">
                                {x.gpa != null ? bn(Number(x.gpa).toFixed(2)) : "—"}
                              </p>
                            </div>
                            <div className="rounded-lg border border-[#E8D49A] bg-[#FDF9EC] p-2">
                              <p className="text-[11px] font-bold text-[#6B4E0E]">গ্রেড</p>
                              <p className="text-base font-extrabold text-[#111111]">{x.grade ?? "—"}</p>
                            </div>
                            <div className="rounded-lg border border-[#E8D49A] bg-[#FDF9EC] p-2">
                              <p className="text-[11px] font-bold text-[#6B4E0E]">মেধাক্রম</p>
                              <p className="text-base font-extrabold text-[#111111]">
                                {x.class_position != null
                                  ? `শ্রেণিতে ${bn(x.class_position)}ম`
                                  : x.hasSection && x.section_position != null
                                    ? `শাখায় ${bn(x.section_position)}ম`
                                    : "—"}
                              </p>
                            </div>
                          </div>

                          {/* Subject-wise Marks + GPA Table */}
                          {subs.length > 0 && (
                            <div className="mt-3 overflow-x-auto rounded-lg border border-[#E8D49A]">
                              <table className="w-full border-collapse text-xs sm:text-sm">
                                <thead>
                                  <tr className="bg-[#111111] text-[#F2C230]">
                                    <th className="border border-[#6B4E0E] px-2.5 py-1.5 text-left">বিষয়</th>
                                    <th className="border border-[#6B4E0E] px-2 py-1.5 text-center">পূর্ণমান</th>
                                    <th className="border border-[#6B4E0E] px-2 py-1.5 text-center">প্রাপ্ত মার্ক</th>
                                    <th className="border border-[#6B4E0E] px-2 py-1.5 text-center">গ্রেড</th>
                                    <th className="border border-[#6B4E0E] px-2 py-1.5 text-center">বিষয়ের জিপিএ</th>
                                    <th className="border border-[#6B4E0E] px-2 py-1.5 text-center">অবস্থা</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {subs.map((rs) => {
                                    const parts = (partsByKey.get(`${x.exam_id}|${x.enrollmentId}|${rs.subject_id}`) ?? []).filter(
                                      (p) => p.kind !== "total",
                                    );
                                    const nopass = rs.passed === false;
                                    return (
                                      <tr key={rs.subject_id} className="hover:bg-[#FDF9EC]">
                                        <td className="border border-[#E8D49A] px-2.5 py-1.5 font-bold text-[#111111]">
                                          {rs.subjects ? rs.subjects.name_bn || rs.subjects.name : "বিষয়"}
                                          {parts.length > 0 && (
                                            <span className="mt-0.5 block text-[11px] font-normal text-[#6B4E0E]">
                                              {parts
                                                .map((p) => `${PART_LABEL[p.kind] ?? p.kind}: ${p.absent ? "অনু." : bn(p.marks)}`)
                                                .join(" + ")}
                                            </span>
                                          )}
                                        </td>
                                        <td className="border border-[#E8D49A] px-2 py-1.5 text-center">{bn(rs.full_marks)}</td>
                                        <td className="border border-[#E8D49A] px-2 py-1.5 text-center font-extrabold text-[#111111]">
                                          {rs.absent && (rs.total == null || rs.total === 0) ? "অনু." : bn(rs.total)}
                                        </td>
                                        <td className={`border border-[#E8D49A] px-2 py-1.5 text-center font-bold ${nopass ? "text-danger" : ""}`}>
                                          {rs.grade ?? "—"}
                                        </td>
                                        <td className={`border border-[#E8D49A] px-2 py-1.5 text-center font-bold ${nopass ? "text-danger" : ""}`}>
                                          {rs.gp != null ? bn(Number(rs.gp).toFixed(2)) : "—"}
                                        </td>
                                        <td className={`border border-[#E8D49A] px-2 py-1.5 text-center text-xs font-extrabold ${nopass ? "text-danger" : "text-[#137333]"}`}>
                                          {rs.absent && (rs.total == null || rs.total === 0)
                                            ? "অনুপস্থিত"
                                            : rs.missing && rs.passed == null
                                              ? "বাকি"
                                              : rs.passed
                                                ? "উত্তীর্ণ"
                                                : "অনুত্তীর্ণ"}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                  <tr className="bg-[#FDF9EC] font-extrabold text-[#111111]">
                                    <td className="border border-[#E8D49A] px-2.5 py-1.5">সর্বমোট</td>
                                    <td className="border border-[#E8D49A] px-2 py-1.5 text-center">{bn(fullDisplay)}</td>
                                    <td className="border border-[#E8D49A] px-2 py-1.5 text-center">{bn(totalDisplay)}</td>
                                    <td className="border border-[#E8D49A] px-2 py-1.5 text-center">{x.grade ?? "—"}</td>
                                    <td className="border border-[#E8D49A] px-2 py-1.5 text-center">
                                      {x.gpa != null ? bn(Number(x.gpa).toFixed(2)) : "—"}
                                    </td>
                                    <td className="border border-[#E8D49A] px-2 py-1.5 text-center">
                                      {x.status === "pass" ? "উত্তীর্ণ" : x.status === "fail" ? "অনুত্তীর্ণ" : "অসম্পূর্ণ"}
                                    </td>
                                  </tr>
                                </tbody>
                              </table>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
            </div>
          )}

          {/* Attendance & Routines */}
          <h3 className="mt-5 text-base font-extrabold text-[#111111]">উপস্থিতি</h3>
          <p className="mt-1 text-sm">
            {c.mineAtt.length === 0 ? "উপস্থিতির তথ্য নেই।" : `মোট ${bn(c.mineAtt.length)} দিনের মধ্যে অনুপস্থিত ${bn(c.absent)} দিন।`}
          </p>

          {c.myRoutines.length > 0 && (
            <div className="mt-5">
              <h3 className="text-base font-extrabold text-[#111111]">ক্লাস ও পরীক্ষার রুটিন</h3>
              <ul className="mt-2 grid gap-1.5 text-sm sm:grid-cols-2">
                {c.myRoutines.map((rt) => (
                  <li key={rt.id} className="rounded-lg border border-[#E8D49A] bg-white px-3 py-2">
                    <b>{rt.kind === "class" ? dayLabel(rt.day_of_week) : rt.exam_date}</b> · {rt.start_time}–{rt.end_time} ·{" "}
                    {rt.subjects ? rt.subjects.name_bn || rt.subjects.name : rt.subject_name}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ))}

      {/* Leave request form */}
      <section className={`${goldCard} p-6`}>
        <h2 className="text-lg font-extrabold">ছুটির আবেদন পাঠান</h2>
        <ActionForm action={portalLeaveRequestAction} submit="আবেদন পাঠান" className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="শিক্ষার্থীর নাম">
            <select name="studentName" className={inputCls}>
              {children.map((c) => (
                <option key={c.studentId} value={c.student.name_bn || c.student.name}>
                  {c.student.name_bn || c.student.name} ({c.primary.classes.name_bn || c.primary.classes.name})
                </option>
              ))}
            </select>
          </Field>
          <Field label="ছুটির তারিখ"><input name="dates" placeholder="যেমন ২২–২৩ নভেম্বর" className={inputCls} /></Field>
          <div className="sm:col-span-2">
            <Field label="কারণ *"><input name="reason" required placeholder="জ্বর / পারিবারিক কারণ" className={inputCls} /></Field>
          </div>
        </ActionForm>

        {myLeave.length > 0 && (
          <ul className="mt-4 grid gap-2 text-xs">
            {(myLeave as { id: string; status: string; reason: string; review_note: string | null }[]).map((l) => (
              <li key={l.id} className="rounded-lg border border-[#E8D49A] bg-white p-2.5">
                <b>{l.status === "approved" ? "অনুমোদিত ✓" : l.status === "rejected" ? "প্রত্যাখ্যাত" : "অপেক্ষমাণ"}</b> — {l.reason}
                {l.review_note && <span className="block text-muted">মন্তব্য: {l.review_note}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
