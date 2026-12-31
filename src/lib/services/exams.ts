import { must, ServiceError, type Db } from "./util";

export interface CreateExamInput {
  sessionId: string;
  name: string;
  nameBn?: string;
  examType: string;
  classIds: string[];
  startDate?: string;
  endDate?: string;
  defaultPassPercent: number;
  passMode: "total" | "per_component";
  allowDecimal: boolean;
  weightPercent?: number;
  /** Make every subject out of this total (e.g. 20, 50, 100). Components are scaled in proportion. Null = use each subject's own full marks. */
  totalFullMarks?: number | null;
  /** Override full marks for a subject component (key = subject_components.id). */
  fullMarks?: Record<string, number>;
  /** Override pass percent for a subject (key = subjects.id). */
  subjectPass?: Record<string, number>;
  createdBy?: string;
}

/** Creates an exam and copies each class's active subjects and component full marks into it. */
export async function createExam(db: Db, a: CreateExamInput): Promise<string> {
  if (a.classIds.length === 0) throw new ServiceError("কমপক্ষে একটি শ্রেণি বাছুন।");
  if (a.totalFullMarks != null && !(a.totalFullMarks > 0 && a.totalFullMarks <= 1000)) throw new ServiceError("পূর্ণমান ১ থেকে ১০০০-এর মধ্যে হতে হবে।");
  if (!(a.defaultPassPercent >= 0 && a.defaultPassPercent <= 100)) throw new ServiceError("পাস শতাংশ ০ থেকে ১০০-এর মধ্যে হতে হবে।");

  const subjects = must(
    await db
      .from("subjects")
      .select("id, class_id, subject_components ( id, default_full_marks, is_active )")
      .in("class_id", a.classIds)
      .eq("is_active", true),
  ) as { id: string; class_id: string; subject_components: { id: string; default_full_marks: number; is_active: boolean }[] }[];
  if (subjects.length === 0) throw new ServiceError("বাছাই করা শ্রেণিতে এখনো কোনো বিষয় নেই। আগে ওপরের মেনু থেকে 'বিষয়' পেজে গিয়ে ওই শ্রেণির বিষয় যোগ করুন, তারপর পরীক্ষা তৈরি করুন।");

  const exam = must(
    await db
      .from("exams")
      .insert({
        session_id: a.sessionId,
        name: a.name.trim(),
        name_bn: a.nameBn?.trim() || null,
        exam_type: a.examType,
        start_date: a.startDate || null,
        end_date: a.endDate || null,
        default_pass_percent: a.defaultPassPercent,
        pass_mode: a.passMode,
        allow_decimal: a.allowDecimal,
        weight_percent: a.weightPercent ?? null,
        created_by: a.createdBy ?? null,
      })
      .select("id")
      .single(),
  );
  const examId = exam.id as string;

  try {
    must(await db.from("exam_classes").insert(a.classIds.map((c) => ({ exam_id: examId, class_id: c })), { count: "exact" }).select("class_id"));
    const es = must(
      await db
        .from("exam_subjects")
        .insert(subjects.map((s) => ({ exam_id: examId, subject_id: s.id, pass_percent: a.subjectPass?.[s.id] ?? null })))
        .select("id, subject_id"),
    ) as { id: string; subject_id: string }[];
    const esBySubject = new Map(es.map((x) => [x.subject_id, x.id]));
    const comps = subjects.flatMap((s) => {
      const active = s.subject_components.filter((c) => c.is_active);
      const sum = active.reduce((n, c) => n + Number(c.default_full_marks), 0);
      let used = 0;
      return active.map((c, i) => {
        let full = Number(c.default_full_marks);
        if (a.totalFullMarks != null && sum > 0) {
          // Scale in proportion; the last component absorbs rounding so the subject totals exactly the chosen marks.
          full = i === active.length - 1 ? Math.round((a.totalFullMarks - used) * 100) / 100 : Math.round(((full * a.totalFullMarks) / sum) * 100) / 100;
          used += full;
        }
        return { exam_subject_id: esBySubject.get(s.id), component_id: c.id, full_marks: a.fullMarks?.[c.id] ?? full };
      });
    });
    const { error } = await db.from("exam_components").insert(comps);
    if (error) throw new ServiceError(error.message);
  } catch (e) {
    // The exam has no marks yet, so removing the partial copy is safe.
    const ids = must(await db.from("exam_subjects").select("id").eq("exam_id", examId)) as { id: string }[];
    if (ids.length) await db.from("exam_components").delete().in("exam_subject_id", ids.map((i) => i.id));
    await db.from("exam_subjects").delete().eq("exam_id", examId);
    await db.from("exam_classes").delete().eq("exam_id", examId);
    await db.from("exams").delete().eq("id", examId);
    throw e;
  }
  return examId;
}

const NEXT: Record<string, string> = { draft: "mark_collection" };

export async function openMarkCollection(db: Db, examId: string) {
  const e = must(await db.from("exams").select("status").eq("id", examId).single());
  if (e.status !== "draft") throw new ServiceError("Only a draft exam can be opened for mark collection");
  must(await db.from("exams").update({ status: NEXT.draft }).eq("id", examId).select("id").single());
}

/** Adds a subject created after the exam to an ongoing exam. Bumps the template version. */
export async function addSubjectToExam(db: Db, examId: string, subjectId: string) {
  const e = must(await db.from("exams").select("status, template_version").eq("id", examId).single());
  if (e.status !== "draft" && e.status !== "mark_collection") throw new ServiceError("Subjects can only be added before review");
  const s = must(await db.from("subjects").select("id, class_id, subject_components ( id, default_full_marks, is_active )").eq("id", subjectId).single()) as unknown as {
    id: string;
    class_id: string;
    subject_components: { id: string; default_full_marks: number; is_active: boolean }[];
  };
  const es = must(await db.from("exam_subjects").insert({ exam_id: examId, subject_id: s.id }).select("id").single());
  const { error } = await db
    .from("exam_components")
    .insert(s.subject_components.filter((c) => c.is_active).map((c) => ({ exam_subject_id: es.id, component_id: c.id, full_marks: c.default_full_marks })));
  if (error) {
    await db.from("exam_subjects").delete().eq("id", es.id);
    throw new ServiceError(error.message);
  }
  must(await db.from("exams").update({ template_version: e.template_version + 1 }).eq("id", examId).select("id").single());
}

/** Finds a year (academic session) by the name the admin typed, or creates it. Any text works, e.g. 2027, ২০২৭ or 2026-27. */
export async function ensureSession(db: Db, rawName: string, createdBy?: string): Promise<string> {
  const name = rawName.trim().replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
  if (name.length < 1 || name.length > 20) throw new ServiceError("সাল ১ থেকে ২০ অক্ষরের মধ্যে লিখুন।");
  const found = must(await db.from("academic_sessions").select("id").eq("name", name).maybeSingle());
  if (found) return found.id as string;
  const cur = must(await db.from("academic_sessions").select("id").eq("is_current", true).maybeSingle());
  const made = must(await db.from("academic_sessions").insert({ name, is_current: !cur, is_active: true, created_by: createdBy ?? null }).select("id").single());
  return made.id as string;
}