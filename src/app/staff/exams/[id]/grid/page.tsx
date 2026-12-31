export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole, STAFF_ROLES } from "@/lib/auth/session";
import { allowedSubjects, loadGrid, loadSectionMatrix } from "@/lib/services/marks";
import { examProgress } from "@/lib/services/workflow";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { submitSubjectAction } from "../../../actions";
import { saveRemarksAction } from "../../../super-actions";
import { MarksGridClient } from "./grid-client";
import { MarksMatrixClient } from "./matrix-client";
import { GridCascadingSelector } from "./section-filter";

export const metadata = { title: "অনলাইন নম্বর টেবিল" };

const COMMENT_LEVELS = ["অতি উত্তম (Excellent)", "উত্তম (Very Good)", "ভালো (Good)", "অগ্রগতিশীল (Improving)", "বিশেষ যত্ন প্রয়োজন (Needs Care)"];

export default async function ExamGridPage({ params, searchParams }: PageProps<"/staff/exams/[id]/grid">) {
  const s = await requireRole(STAFF_ROLES);
  const { id } = await params;
  const q = await searchParams;
  const admin = ADMIN_ROLES.includes(s.role);
  const db = supabaseAdmin();

  const { data: exam } = await db.from("exams").select("id, name, name_bn, status, session_id").eq("id", id).maybeSingle();
  if (!exam) notFound();

  const progress = await examProgress(db, id);
  const allowedList: typeof progress = [];
  const sectionChecked = new Map<string, string[] | null>();

  for (const row of progress) {
    let allowed = sectionChecked.get(row.sectionId);
    if (allowed === undefined) {
      allowed = await allowedSubjects(db, { userId: s.userId, role: s.role, classId: row.classId, sectionId: row.sectionId });
      sectionChecked.set(row.sectionId, allowed);
    }
    if (!allowed || allowed.includes(row.subjectId)) allowedList.push(row);
  }

  const pickedSection = typeof q.section === "string" && allowedList.some((x) => x.sectionId === q.section) ? q.section : allowedList[0]?.sectionId;
  const sectionSubjects = allowedList.filter((x) => x.sectionId === pickedSection);
  const explicitSubject = typeof q.subject === "string" && sectionSubjects.some((x) => x.subjectId === q.subject);
  const mode = q.mode === "single" || (explicitSubject && q.mode !== "matrix") ? "single" : "matrix";
  const pickedSubject = explicitSubject ? (q.subject as string) : sectionSubjects[0]?.subjectId;

  const [grid, matrix] = await Promise.all([
    mode === "single" && pickedSection && pickedSubject
      ? loadGrid(db, { examId: id, sectionId: pickedSection, subjectId: pickedSubject, userId: s.userId, role: s.role })
      : Promise.resolve(null),
    mode === "matrix" && pickedSection
      ? loadSectionMatrix(db, { examId: id, sectionId: pickedSection, userId: s.userId, role: s.role })
      : Promise.resolve(null),
  ]);
  const locked = grid ? !admin && (grid.submissionStatus !== "draft" && grid.submissionStatus !== "pending" || exam.status !== "mark_collection") : true;

  // Also load roster + existing remarks for the section (for Play/Nursery comments & marksheet remarks)
  const { data: clsInfo } = pickedSection ? await db.from("sections").select("class_id, classes ( eval_type )").eq("id", pickedSection).single() : { data: null };
  const evalType = (clsInfo as unknown as { classes?: { eval_type?: string } } | null)?.classes?.eval_type ?? "gpa";
  const remarkStudents = grid?.students ?? matrix?.students ?? [];
  let remarksMap = new Map<string, { remarks: string | null; commentLevel: string | null }>();
  if (remarkStudents.length) {
    try {
      const { data: remRows } = await db
        .from("results")
        .select("enrollment_id, remarks, comment_level")
        .eq("exam_id", id)
        .in("enrollment_id", remarkStudents.map((x) => x.enrollmentId));
      for (const r of (remRows ?? []) as { enrollment_id: string; remarks: string | null; comment_level: string | null }[]) {
        remarksMap.set(r.enrollment_id, { remarks: r.remarks, commentLevel: r.comment_level });
      }
    } catch {
      remarksMap = new Map();
    }
  }

  return (
    <main className="grid max-w-full gap-6">
      <PageHeader
        title={`অনলাইন নম্বর এন্ট্রি টেবিল · ${exam.name_bn || exam.name}`}
        subtitle="ভর্তির সময় থেকেই থাকা শিক্ষার্থী নাম, আইডি ও রোল এখানে সাজানো আছে — শুধু কে কোন বিষয়ে কত পেয়েছে তা বসিয়ে সংরক্ষণ করুন।"
        steps={[
          "১. উপর থেকে শ্রেণি ও শাখা বাছুন (ডিফল্টভাবে সব বিষয়ের এক টেবিল খুলবে)।",
          "২. বাংলা, ইংরেজি, গণিত... প্রতিটি বিষয়ের ঘরে প্রাপ্ত নম্বর লিখুন; অনুপস্থিত থাকলে A লিখুন।",
          "৩. ‘সব নম্বর সংরক্ষণ করুন’ চাপুন — এবং কাজ শেষে ‘সংরক্ষণ ও জমা দিন’ বোতামে চাপ দিন।",
        ]}
        backHref={`/staff/exams/${id}/entry`}
        backLabel="Excel / CSV আপলোড পাতা"
      />

      {allowedList.length === 0 ? (
        <p className={panelCard}>এই পরীক্ষায় আপনাকে কোনো বিষয়ের দায়িত্ব দেওয়া হয়নি, অথবা এখনো বিষয়-শাখা তৈরি হয়নি।</p>
      ) : (
        <>
          <section className={panelCard}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <GridCascadingSelector
                examId={id}
                mode={mode}
                pickedClassId={allowedList.find((x) => x.sectionId === pickedSection)?.classId ?? allowedList[0].classId}
                pickedSectionId={pickedSection ?? allowedList[0].sectionId}
                pickedSubjectId={pickedSubject}
                items={allowedList}
              />

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Link
                  href={`/staff/exams/${id}/grid?section=${pickedSection ?? ""}&mode=matrix`}
                  className={`rounded-lg border px-3 py-2 font-bold ${mode === "matrix" ? "border-[#111111] bg-[#111111] text-[#F2C230]" : "border-[#C8961E] bg-white hover:bg-[#F2DA94]"}`}
                >
                  সব বিষয় এক টেবিলে
                </Link>
                <Link
                  href={`/staff/exams/${id}/grid?section=${pickedSection ?? ""}&subject=${pickedSubject ?? ""}&mode=single`}
                  className={`rounded-lg border px-3 py-2 font-bold ${mode === "single" ? "border-[#111111] bg-[#111111] text-[#F2C230]" : "border-[#C8961E] bg-white hover:bg-[#F2DA94]"}`}
                >
                  একটি করে বিষয়
                </Link>
                <Link href={`/staff/exams/${id}/entry`} className="ml-2 font-bold text-[#6B4E0E] underline">
                  Excel / CSV ফাইল আপলোড →
                </Link>
              </div>
            </div>
          </section>

          {mode === "matrix" && matrix && (
            <section className={panelCard}>
              <h2 className="mb-3 text-lg font-extrabold">
                {matrix.className} · শাখা {matrix.sectionName} · সব বিষয়ের সমন্বিত নম্বর টেবিল
              </h2>
              <MarksMatrixClient
                examId={id}
                sectionId={pickedSection!}
                allowDecimal={matrix.exam.allowDecimal}
                canEditExam={exam.status === "mark_collection"}
                isAdmin={admin}
                subjects={matrix.subjects}
                students={matrix.students}
                initialMarks={matrix.marks}
              />
            </section>
          )}

          {mode === "single" && grid && (
            <section className={panelCard}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-extrabold">{grid.className} · শাখা {grid.sectionName} · {grid.subjectName}</h2>
                {pickedSection && pickedSubject && exam.status === "mark_collection" && (
                  <ActionForm action={submitSubjectAction} submit="এই বিষয় জমা দিন (Submit)" className="flex items-center gap-3">
                    <input type="hidden" name="examId" value={id} />
                    <input type="hidden" name="sectionId" value={pickedSection} />
                    <input type="hidden" name="subjectId" value={pickedSubject} />
                  </ActionForm>
                )}
              </div>
              <MarksGridClient
                examId={id}
                sectionId={pickedSection!}
                subjectId={pickedSubject!}
                allowDecimal={grid.exam.allowDecimal}
                locked={locked}
                components={grid.components}
                students={grid.students}
                initialMarks={grid.marks}
              />
            </section>
          )}

          {remarkStudents.length > 0 && (
            <section className={panelCard}>
              <h2 className="text-lg font-extrabold">
                {evalType === "comment" ? "মন্তব্যভিত্তিক মূল্যায়ন (প্লে / নার্সারি)" : "শ্রেণি শিক্ষকের মন্তব্য (মার্কশিটের জন্য, ঐচ্ছিক)"}
              </h2>
              <p className="mt-1 text-xs text-muted">
                {evalType === "comment"
                  ? "প্লে ও নার্সারির জন্য নম্বরের পরিবর্তে এখান থেকে প্রতিটি শিশুর মূল্যায়ন স্তর ও মন্তব্য সংরক্ষণ করুন।"
                  : "প্রতিটি শিক্ষার্থীর মার্কশিটে শিক্ষকের মন্তব্য দেখাতে চাইলে এখানে লিখে সংরক্ষণ করুন।"}
              </p>
              <ActionForm action={saveRemarksAction} submit="সব মন্তব্য সংরক্ষণ করুন" className="mt-4 grid gap-3">
                <input type="hidden" name="examId" value={id} />
                <div className="overflow-x-auto">
                  <table className="w-full bg-white text-sm">
                    <thead>
                      <tr>
                        <th className="border p-2 text-left">রোল</th>
                        <th className="border p-2 text-left">নাম</th>
                        {evalType === "comment" && <th className="border p-2 text-left">মূল্যায়ন স্তর</th>}
                        <th className="border p-2 text-left">শিক্ষকের মন্তব্য</th>
                      </tr>
                    </thead>
                    <tbody>
                      {remarkStudents.map((st) => {
                        const rem = remarksMap.get(st.enrollmentId);
                        return (
                          <tr key={st.enrollmentId}>
                            <td className="border p-2 font-bold">
                              <input type="hidden" name="enrollmentId" value={st.enrollmentId} />
                              {st.roll}
                            </td>
                            <td className="border p-2 font-semibold">{st.name}</td>
                            {evalType === "comment" && (
                              <td className="border p-2">
                                <select name={`level_${st.enrollmentId}`} defaultValue={rem?.commentLevel ?? ""} className="h-9 w-full border border-[#D9C58F] px-2">
                                  <option value="">বাছুন</option>
                                  {COMMENT_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                                </select>
                              </td>
                            )}
                            <td className="border p-2">
                              <input name={`remarks_${st.enrollmentId}`} defaultValue={rem?.remarks ?? ""} placeholder="যেমন: পড়াশোনায় মনোযোগী ও নিয়মিত" className="h-9 w-full border border-[#D9C58F] px-2" />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </ActionForm>
            </section>
          )}
        </>
      )}
    </main>
  );
}
