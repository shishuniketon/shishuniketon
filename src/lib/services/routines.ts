import { must, ServiceError, type Db } from "./util";

export type RoutineKind = "class" | "exam";
export type DayOfWeek = "sat" | "sun" | "mon" | "tue" | "wed" | "thu" | "fri";

export const DAYS_BN: { key: DayOfWeek; label: string }[] = [
  { key: "sun", label: "রবিবার" },
  { key: "mon", label: "সোমবার" },
  { key: "tue", label: "মঙ্গলবার" },
  { key: "wed", label: "বুধবার" },
  { key: "thu", label: "বৃহস্পতিবার" },
  { key: "sat", label: "শনিবার" },
];

export interface RoutineRow {
  id: string;
  session_id: string;
  kind: RoutineKind;
  class_id: string;
  section_id: string | null;
  exam_id: string | null;
  day_of_week: DayOfWeek | null;
  exam_date: string | null;
  period_no: number;
  start_time: string;
  end_time: string;
  subject_id: string | null;
  subject_name: string | null;
  teacher_id: string | null;
  room: string | null;
  is_published: boolean;
  classes?: { name: string; name_bn: string | null } | null;
  sections?: { name: string; name_bn: string | null } | null;
  subjects?: { name: string; name_bn: string | null } | null;
  exams?: { name: string; name_bn: string | null } | null;
  teachers?: { profiles: { full_name: string } | null } | null;
}

export async function listRoutines(db: Db, filter?: { sessionId?: string; kind?: RoutineKind; classId?: string; publishedOnly?: boolean }): Promise<RoutineRow[]> {
  try {
    let q = db
      .from("routines")
      .select(
        "id, session_id, kind, class_id, section_id, exam_id, day_of_week, exam_date, period_no, start_time, end_time, subject_id, subject_name, teacher_id, room, is_published, classes ( name, name_bn ), sections ( name, name_bn ), subjects ( name, name_bn ), exams ( name, name_bn ), teachers ( profiles ( full_name ) )",
      )
      .order("period_no")
      .order("start_time");
    if (filter?.sessionId) q = q.eq("session_id", filter.sessionId);
    if (filter?.kind) q = q.eq("kind", filter.kind);
    if (filter?.classId) q = q.eq("class_id", filter.classId);
    if (filter?.publishedOnly) q = q.eq("is_published", true);
    const { data, error } = await q;
    if (error || !data) return [];
    return data as unknown as RoutineRow[];
  } catch {
    return [];
  }
}

export async function createRoutineSlot(
  db: Db,
  a: {
    sessionId: string;
    kind: RoutineKind;
    classId: string;
    sectionId?: string | null;
    examId?: string | null;
    dayOfWeek?: DayOfWeek | null;
    examDate?: string | null;
    periodNo: number;
    startTime: string;
    endTime: string;
    subjectId?: string | null;
    subjectName?: string | null;
    teacherId?: string | null;
    room?: string | null;
    isPublished?: boolean;
    createdBy?: string;
  },
) {
  if (a.kind === "class" && !a.dayOfWeek) throw new ServiceError("ক্লাস রুটিনের জন্য বার নির্বাচন করুন।");
  if (a.kind === "exam" && !a.examDate) throw new ServiceError("পরীক্ষার রুটিনের জন্য তারিখ দিন।");
  if (!a.subjectId && !a.subjectName?.trim()) throw new ServiceError("বিষয় নির্বাচন করুন অথবা বিবরণ লিখুন (যেমন: টিফিন)।");

  // Warn / prevent exact teacher double-booking on same day & start_time in class routine
  if (a.kind === "class" && a.teacherId && a.dayOfWeek) {
    const { data: clash } = await db
      .from("routines")
      .select("id, classes ( name_bn, name )")
      .eq("session_id", a.sessionId)
      .eq("kind", "class")
      .eq("day_of_week", a.dayOfWeek)
      .eq("teacher_id", a.teacherId)
      .eq("start_time", a.startTime)
      .limit(1);
    if (clash && clash.length > 0) {
      const c = (clash[0] as unknown as { classes?: { name: string; name_bn: string | null } }).classes;
      throw new ServiceError(`এই শিক্ষক ওই দিন ${a.startTime} সময়ে (${c?.name_bn || c?.name || "অন্য শ্রেণিতে"}) নির্ধারিত আছেন।`);
    }
  }

  const row = must(
    await db
      .from("routines")
      .insert({
        session_id: a.sessionId,
        kind: a.kind,
        class_id: a.classId,
        section_id: a.sectionId || null,
        exam_id: a.examId || null,
        day_of_week: a.kind === "class" ? a.dayOfWeek! : null,
        exam_date: a.kind === "exam" ? a.examDate! : null,
        period_no: a.periodNo,
        start_time: a.startTime.trim(),
        end_time: a.endTime.trim(),
        subject_id: a.subjectId || null,
        subject_name: a.subjectName?.trim() || null,
        teacher_id: a.teacherId || null,
        room: a.room?.trim() || null,
        is_published: a.isPublished ?? true,
        created_by: a.createdBy ?? null,
      })
      .select("id")
      .single(),
  );
  return row.id as string;
}

export async function toggleRoutinePublish(db: Db, id: string, published: boolean, updatedBy?: string) {
  must(await db.from("routines").update({ is_published: published, updated_by: updatedBy ?? null }).eq("id", id).select("id").single());
}

export async function deleteRoutineSlot(db: Db, id: string) {
  must(await db.from("routines").delete().eq("id", id).select("id").single());
}
