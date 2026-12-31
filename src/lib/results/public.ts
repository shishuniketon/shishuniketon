import "server-only";
import { computeExam, type ExamSubjectConfig, type StoredMark } from "@/lib/grading/exam-results";
import { DEFAULT_GRADE_SCALE, type GradeScaleItem } from "@/lib/grading/types";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Everything the public marksheet shows. Never includes date of birth or address. */
export interface Marksheet {
  token: string;
  superseded: boolean;
  exam: { id: string; name: string; type: string; session: string };
  className: string;
  evalType: "gpa" | "marks" | "comment";
  student: {
    name: string;
    father: string | null;
    mother: string | null;
    roll: number;
    code: string;
    section: string;
    group: string | null;
    photoPath?: string | null;
  };
  status: "pass" | "fail" | "incomplete" | "withheld";
  remarks: string | null;
  commentLevel: string | null;
  subjects: {
    name: string;
    code?: string | null;
    isOptional?: boolean;
    order: number;
    components: { kind: string; full: number; marks: number | null; absent: boolean }[];
    total: number | null;
    full: number | null;
    highest?: number | null;
    grade: string | null;
    gp: number | null;
    passed: boolean | null;
    absent: boolean;
    missing: boolean;
  }[];
  overall: { totalMarks: number | null; fullMarks: number | null; percent: number | null; gpa: number | null; grade: string | null };
  classPosition: number | null;
  sectionPosition: number | null;
  classTotalStudents?: number | null;
  gradeScale?: GradeScaleItem[];
  publishedAt: string | null;
  /** Days present out of days recorded. Null when attendance is not recorded or the table is unavailable. */
  attendance: { total: number; present: number } | null;
}

const isInternalSection = (name: string | null | undefined) => !name || name.trim() === "__none__";
const cleanSectionName = (name: string | null | undefined, nameBn: string | null | undefined): string => {
  if (isInternalSection(name)) return "";
  return nameBn || name || "";
};

const SELECT = `
  id, exam_id, enrollment_id, total_marks, full_marks, percent, gpa, grade, status,
  class_position, section_position, verify_token, is_published, published_at, calc_version,
  exams ( id, name, name_bn, exam_type, scale_id, default_pass_percent, pass_mode, academic_sessions ( name ) ),
  enrollments!inner (
    id, roll, class_id, section_id, group_id,
    students ( name, name_bn, father_name, mother_name, student_code, photo_path ),
    sections ( name, name_bn ),
    classes ( name, name_bn, eval_type ),
    groups ( name, name_bn )
  ),
  result_subjects ( subject_id, total, full_marks, grade, gp, passed, absent, missing, subjects ( id, name, name_bn, code, is_optional, display_order ) )
`;

async function remarksFor(resultId: string): Promise<{ remarks: string | null; commentLevel: string | null }> {
  try {
    const { data, error } = await supabaseAdmin().from("results").select("remarks, comment_level").eq("id", resultId).maybeSingle();
    if (error || !data) return { remarks: null, commentLevel: null };
    return { remarks: (data as Row).remarks ?? null, commentLevel: (data as Row).comment_level ?? null };
  } catch {
    return { remarks: null, commentLevel: null };
  }
}

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function attendanceFor(enrollmentId: string): Promise<Marksheet["attendance"]> {
  try {
    const { data, error } = await supabaseAdmin().from("attendance").select("status").eq("enrollment_id", enrollmentId);
    if (error || !data || data.length === 0) return null;
    return { total: data.length, present: data.filter((a) => a.status === "present" || a.status === "late").length };
  } catch {
    return null;
  }
}

interface ExamExtras {
  gradeScale: GradeScaleItem[];
  highestBySubject: Map<string, number>;
  classTotalStudents: Map<string, number>;
}

async function loadExamExtras(examId: string, scaleId: string | null | undefined, classIds: string[]): Promise<ExamExtras> {
  const db = supabaseAdmin();
  let gradeScale: GradeScaleItem[] = DEFAULT_GRADE_SCALE;
  try {
    let targetScaleId = scaleId ?? null;
    if (!targetScaleId) {
      const { data: defScale } = await db.from("grade_scales").select("id").eq("is_default", true).limit(1).maybeSingle();
      targetScaleId = defScale?.id ?? null;
    }
    if (targetScaleId) {
      const { data: items } = await db
        .from("grade_scale_items")
        .select("min_percent, grade, gp, is_fail")
        .eq("scale_id", targetScaleId)
        .order("min_percent", { ascending: false });
      if (items && items.length > 0) {
        gradeScale = items.map((x) => ({
          minPercent: Number(x.min_percent),
          grade: String(x.grade),
          gp: Number(x.gp),
          isFail: !!x.is_fail,
        }));
      }
    }
  } catch {
    gradeScale = DEFAULT_GRADE_SCALE;
  }

  const highestBySubject = new Map<string, number>();
  const classTotalStudents = new Map<string, number>();
  const uniqClasses = [...new Set(classIds.filter(Boolean))];
  if (uniqClasses.length > 0) {
    try {
      const { data: allRes } = await db
        .from("results")
        .select("status, enrollments!inner ( class_id ), result_subjects ( subject_id, total, absent )")
        .eq("exam_id", examId)
        .in("enrollments.class_id", uniqClasses)
        .limit(2000);
      for (const r of (allRes ?? []) as unknown as {
        status: string;
        enrollments: { class_id: string };
        result_subjects: { subject_id: string; total: number | null; absent: boolean }[];
      }[]) {
        const cid = r.enrollments?.class_id;
        if (!cid) continue;
        classTotalStudents.set(cid, (classTotalStudents.get(cid) ?? 0) + 1);
        if (r.status === "withheld" || r.status === "incomplete") continue;
        for (const rs of r.result_subjects ?? []) {
          if (rs.absent || rs.total == null) continue;
          const key = `${cid}|${rs.subject_id}`;
          const val = Number(rs.total);
          highestBySubject.set(key, Math.max(highestBySubject.get(key) ?? -1, val));
        }
      }
    } catch {
      // keep optional extras non-fatal
    }
  }

  return { gradeScale, highestBySubject, classTotalStudents };
}

async function build(row: Row, extras?: ExamExtras): Promise<Marksheet> {
  const db = supabaseAdmin();
  const isWithheld = row.status === "withheld";
  const resolvedExtras = extras ?? (await loadExamExtras(row.exam_id, row.exams?.scale_id, [row.enrollments?.class_id]));

  const e = row.enrollments as Row;
  const classId = String(e.class_id ?? "");
  let components: Map<string, Marksheet["subjects"][number]["components"]> = new Map();
  let marksRaw: { subject_id: string; component_id: string; marks: number | null; status: string }[] = [];
  let examSubjectsRaw: Row[] = [];

  if (!isWithheld) {
    const [{ data: marks }, { data: examSubjects }] = await Promise.all([
      db.from("mark_entries").select("subject_id, component_id, marks, status").eq("exam_id", row.exam_id).eq("enrollment_id", row.enrollment_id),
      db
        .from("exam_subjects")
        .select(
          "subject_id, pass_percent, pass_mode, subjects!inner ( id, name, name_bn, code, class_id, group_id, is_optional, display_order, is_active ), exam_components ( full_marks, pass_percent, component_id, subject_components ( kind, display_order ) )",
        )
        .eq("exam_id", row.exam_id)
        .eq("subjects.class_id", classId)
        .eq("subjects.is_active", true),
    ]);
    marksRaw = (marks ?? []) as typeof marksRaw;
    examSubjectsRaw = (examSubjects ?? []) as Row[];
    components = new Map();
    for (const es of examSubjectsRaw) {
      const list = [...(es.exam_components as Row[])]
        .sort((a, b) => (a.subject_components?.display_order ?? 0) - (b.subject_components?.display_order ?? 0))
        .map((ec) => {
          const m = marksRaw.find((x) => x.subject_id === es.subject_id && x.component_id === ec.component_id);
          return { kind: String(ec.subject_components?.kind ?? ""), full: Number(ec.full_marks), marks: m?.marks == null ? null : Number(m.marks), absent: m?.status === "absent" };
        });
      components.set(es.subject_id as string, list);
    }
  }

  let subjects: Marksheet["subjects"] = isWithheld
    ? []
    : ((row.result_subjects as Row[]) ?? [])
        .map((rs) => {
          const sid = rs.subjects?.id ?? rs.subject_id;
          const high = resolvedExtras.highestBySubject.get(`${classId}|${sid}`);
          const rawComps = components.get(sid) ?? [];
          const comps =
            rawComps.length > 0
              ? rawComps
              : rs.total != null || rs.absent
                ? [{ kind: "total", full: rs.full_marks == null ? 100 : Number(rs.full_marks), marks: rs.total == null ? null : Number(rs.total), absent: !!rs.absent }]
                : [];
          return {
            name: rs.subjects?.name_bn || rs.subjects?.name || "",
            code: (rs.subjects?.code as string | null) ?? null,
            isOptional: !!rs.subjects?.is_optional,
            order: rs.subjects?.display_order ?? 0,
            components: comps,
            total: rs.total == null ? null : Number(rs.total),
            full: rs.full_marks == null ? null : Number(rs.full_marks),
            highest: high !== undefined && high >= 0 ? high : null,
            grade: rs.grade ?? null,
            gp: rs.gp == null ? null : Number(rs.gp),
            passed: rs.passed ?? null,
            absent: !!rs.absent,
            missing: !!rs.missing,
          };
        })
        .sort((a, b) => a.order - b.order);

  let derivedOverall: Marksheet["overall"] | null = null;
  let derivedStatus: Marksheet["status"] | null = null;

  // Fallback for already-published exams where a class was marked eval_type="comment" so result_subjects wasn't populated yet
  if (!isWithheld && subjects.length === 0 && marksRaw.length > 0 && examSubjectsRaw.length > 0) {
    const configs: ExamSubjectConfig[] = examSubjectsRaw.map((x) => ({
      subjectId: String(x.subject_id),
      optional: !!x.subjects?.is_optional,
      passPercent: Number(x.pass_percent ?? row.exams?.default_pass_percent ?? 33),
      passMode: (x.pass_mode ?? row.exams?.pass_mode ?? "total") as "total" | "per_component",
      components: ((x.exam_components as Row[]) ?? []).map((c) => ({
        componentId: String(c.component_id),
        key: String(c.subject_components?.kind ?? "total"),
        full: Number(c.full_marks),
        passPercent: c.pass_percent == null ? undefined : Number(c.pass_percent),
      })),
    }));
    const storedMarks: StoredMark[] = marksRaw.map((m) => ({
      enrollmentId: row.enrollment_id,
      subjectId: m.subject_id,
      componentId: m.component_id,
      marks: m.marks == null ? null : Number(m.marks),
      status: m.status as StoredMark["status"],
    }));
    const enrGroupId = (e.group_id as string | null) ?? null;
    const computedList = computeExam({
      subjects: configs,
      students: [{ enrollmentId: row.enrollment_id, roll: e.roll, sectionId: String(e.section_id ?? "") }],
      marks: storedMarks,
      scale: resolvedExtras.gradeScale,
      options: { mode: "gpa", fourthSubjectEnabled: true },
      applicable: (_eid, sid) => {
        const subGroup = (examSubjectsRaw.find((x) => x.subject_id === sid)?.subjects?.group_id as string | null) ?? null;
        return subGroup === null || subGroup === enrGroupId;
      },
    });
    const out = computedList[0];
    if (out) {
      subjects = out.subjects
        .filter((so) => !so.missing || storedMarks.some((m) => m.subjectId === so.id))
        .map((so) => {
          const esMeta = examSubjectsRaw.find((x) => x.subject_id === so.id)?.subjects;
          return {
            name: esMeta?.name_bn || esMeta?.name || "",
            code: (esMeta?.code as string | null) ?? null,
            isOptional: !!esMeta?.is_optional,
            order: Number(esMeta?.display_order ?? 0),
            components: components.get(so.id) ?? [],
            total: so.missing ? null : so.total,
            full: so.full,
            highest: resolvedExtras.highestBySubject.get(`${classId}|${so.id}`) ?? null,
            grade: so.grade ?? null,
            gp: so.gp ?? null,
            passed: so.missing ? null : so.passed,
            absent: so.absent,
            missing: so.missing,
          };
        })
        .sort((a, b) => a.order - b.order);
      derivedOverall = {
        totalMarks: out.overall.totalMarks,
        fullMarks: out.overall.fullMarks,
        percent: out.overall.percent,
        gpa: out.overall.gpa,
        grade: out.overall.grade,
      };
      derivedStatus = out.overall.status;
    }
  }

  const num = (v: unknown) => (v == null ? null : Number(v));
  const [att, rem] = isWithheld ? [null, { remarks: null, commentLevel: null }] : await Promise.all([attendanceFor(row.enrollment_id), remarksFor(row.id)]);
  const partialTotal = subjects.reduce((sum, s) => sum + (s.total ?? 0), 0);
  const partialFull = subjects.reduce((sum, s) => sum + (s.full ?? 0), 0);
  return {
    token: row.verify_token,
    superseded: false,
    exam: { id: row.exam_id, name: row.exams?.name_bn || row.exams?.name, type: row.exams?.exam_type, session: row.exams?.academic_sessions?.name },
    className: e.classes?.name_bn || e.classes?.name,
    evalType: (e.classes?.eval_type as Marksheet["evalType"]) || "gpa",
    student: {
      name: e.students?.name_bn || e.students?.name,
      father: e.students?.father_name ?? null,
      mother: e.students?.mother_name ?? null,
      roll: e.roll,
      code: e.students?.student_code,
      section: cleanSectionName(e.sections?.name, e.sections?.name_bn),
      group: e.groups?.name_bn || e.groups?.name || null,
      photoPath: e.students?.photo_path ?? null,
    },
    status: derivedStatus ?? row.status,
    remarks: rem.remarks,
    commentLevel: rem.commentLevel,
    subjects,
    overall: isWithheld
      ? { totalMarks: null, fullMarks: null, percent: null, gpa: null, grade: null }
      : derivedOverall ?? {
          totalMarks: num(row.total_marks) ?? (subjects.length > 0 ? partialTotal : null),
          fullMarks: num(row.full_marks) ?? (subjects.length > 0 ? partialFull : null),
          percent: num(row.percent),
          gpa: num(row.gpa),
          grade: row.grade ?? null,
        },
    classPosition: isWithheld ? null : row.class_position,
    sectionPosition: isWithheld ? null : row.section_position,
    classTotalStudents: resolvedExtras.classTotalStudents.get(classId) ?? null,
    gradeScale: resolvedExtras.gradeScale,
    publishedAt: row.published_at,
    attendance: att,
  };
}

/** Public search. Published results only. */
export async function findPublishedByRoll(args: { examId: string; classId: string; roll: number }): Promise<Marksheet | null> {
  const { data, error } = await supabaseAdmin()
    .from("results")
    .select(SELECT)
    .eq("exam_id", args.examId)
    .eq("is_published", true)
    .eq("enrollments.class_id", args.classId)
    .eq("enrollments.roll", args.roll)
    .limit(1);
  if (error) throw new Error(error.message);
  return data?.[0] ? build(data[0] as Row) : null;
}

export async function findPublishedByToken(token: string): Promise<Marksheet | null> {
  if (!/^[a-f0-9]{48}$/.test(token)) return null;
  const { data, error } = await supabaseAdmin().from("results").select(SELECT).eq("verify_token", token).eq("is_published", true).limit(1);
  if (error) throw new Error(error.message);
  if (data?.[0]) return build(data[0] as Row);
  // Check if token belonged to a superseded marksheet version
  try {
    const { data: old } = await supabaseAdmin().from("result_versions").select("id").eq("snapshot->>verify_token", token).limit(1);
    if (old && old.length > 0) {
      return {
        token,
        superseded: true,
        exam: { id: "", name: "", type: "", session: "" },
        className: "",
        evalType: "gpa",
        student: { name: "", father: null, mother: null, roll: 0, code: "", section: "", group: null },
        status: "withheld",
        remarks: null,
        commentLevel: null,
        subjects: [],
        overall: { totalMarks: null, fullMarks: null, percent: null, gpa: null, grade: null },
        classPosition: null,
        sectionPosition: null,
        publishedAt: null,
        attendance: null,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

/** Loads all marksheets for a class in an exam (Admin bulk print). */
export async function findExamMarksheets(examId: string, classId?: string): Promise<Marksheet[]> {
  let q = supabaseAdmin().from("results").select(SELECT).eq("exam_id", examId).limit(500);
  if (classId) q = q.eq("enrollments.class_id", classId);
  const { data, error } = await q;
  if (error || !data || data.length === 0) return [];
  const rows = (data as Row[]).sort((a, b) => (a.enrollments?.roll ?? 0) - (b.enrollments?.roll ?? 0));
  const extras = await loadExamExtras(
    examId,
    rows[0].exams?.scale_id,
    rows.map((r) => String(r.enrollments?.class_id ?? "")),
  );
  return Promise.all(rows.map((r) => build(r, extras)));
}

/** Exam types a visitor can pick even before the admin has created that exam. */
export const STANDARD_EXAM_TYPES: { type: string; bn: string }[] = [
  { type: "Class Test", bn: "শ্রেণি পরীক্ষা" },
  { type: "Unit/Term", bn: "সাময়িক পরীক্ষা" },
  { type: "Half-Yearly", bn: "অর্ধবার্ষিক পরীক্ষা" },
  { type: "Annual", bn: "বার্ষিক পরীক্ষা" },
  { type: "Pre-Test/Test", bn: "নির্বাচনী পরীক্ষা" },
  { type: "Model Test", bn: "মডেল টেস্ট" },
  { type: "Admission Test", bn: "ভর্তি পরীক্ষা" },
];

/**
 * Options for the public results page: returns ONLY sessions, exams, classes, and non-internal sections
 * that actually have published results added by an admin, super-admin, or teacher (zero unused/extra items).
 */
export async function listSearchOptions() {
  const db = supabaseAdmin();
  const { data: pubExams } = await db
    .from("exams")
    .select("id, name, name_bn, exam_type, session_id")
    .eq("status", "published")
    .order("created_at", { ascending: false });

  const examList = (pubExams ?? []) as { id: string; name: string; name_bn: string | null; exam_type: string; session_id: string }[];
  if (examList.length === 0) {
    return { sessions: [], exams: [], classes: [], sections: [] };
  }

  const examIds = examList.map((e) => e.id);
  const { data: pubResults } = await db
    .from("results")
    .select(
      "exam_id, enrollments!inner ( session_id, class_id, section_id, classes!inner ( id, name, name_bn, display_order, is_active ), sections!inner ( id, class_id, name, name_bn, is_active ) )",
    )
    .in("exam_id", examIds)
    .eq("is_published", true)
    .limit(5000);

  const usedSessionIds = new Set<string>();
  const usedClassMap = new Map<string, { id: string; name: string; order: number }>();
  const usedSectionMap = new Map<string, { id: string; classId: string; name: string }>();
  const examClassSets = new Map<string, Set<string>>();
  const examSectionsByClass = new Map<string, Map<string, Set<string>>>();

  for (const row of (pubResults ?? []) as unknown as {
    exam_id: string;
    enrollments: {
      session_id: string;
      class_id: string;
      section_id: string;
      classes: { id: string; name: string; name_bn: string | null; display_order: number | null; is_active: boolean } | null;
      sections: { id: string; class_id: string; name: string; name_bn: string | null; is_active: boolean } | null;
    };
  }[]) {
    const enr = row.enrollments;
    if (!enr || enr.classes?.is_active === false) continue;

    usedSessionIds.add(enr.session_id);
    if (enr.classes) {
      usedClassMap.set(enr.class_id, {
        id: enr.classes.id,
        name: enr.classes.name_bn || enr.classes.name,
        order: enr.classes.display_order ?? 0,
      });
    }

    if (!examClassSets.has(row.exam_id)) examClassSets.set(row.exam_id, new Set());
    examClassSets.get(row.exam_id)!.add(enr.class_id);

    if (enr.sections && enr.sections.is_active !== false && !isInternalSection(enr.sections.name)) {
      usedSectionMap.set(enr.section_id, {
        id: enr.sections.id,
        classId: enr.sections.class_id,
        name: enr.sections.name_bn || enr.sections.name,
      });
      if (!examSectionsByClass.has(row.exam_id)) examSectionsByClass.set(row.exam_id, new Map());
      const clsMap = examSectionsByClass.get(row.exam_id)!;
      if (!clsMap.has(enr.class_id)) clsMap.set(enr.class_id, new Set());
      clsMap.get(enr.class_id)!.add(enr.section_id);
    }
  }

  const sessionIds = [...usedSessionIds];
  const { data: sessions } = sessionIds.length
    ? await db.from("academic_sessions").select("id, name, is_current").in("id", sessionIds).eq("is_active", true).order("name", { ascending: false })
    : { data: [] };

  const visibleExams = examList
    .filter((ex) => (examClassSets.get(ex.id)?.size ?? 0) > 0)
    .map((x) => {
      const secMapObj: Record<string, string[]> = {};
      for (const [cid, sset] of examSectionsByClass.get(x.id)?.entries() ?? []) {
        secMapObj[cid] = [...sset];
      }
      return {
        id: x.id,
        name: x.name_bn || x.name,
        type: x.exam_type,
        sessionId: x.session_id,
        classIds: [...(examClassSets.get(x.id) ?? [])],
        sectionsByClass: secMapObj,
      };
    });

  return {
    sessions: (sessions ?? []).map((x) => ({ id: x.id as string, name: x.name as string, current: !!x.is_current })),
    exams: visibleExams,
    classes: [...usedClassMap.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)).map(({ id, name }) => ({ id, name })),
    sections: [...usedSectionMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

async function resolveExamIdsForChoice(args: { sessionId: string; classId: string; exam: string }): Promise<string[]> {
  const db = supabaseAdmin();
  if (args.exam.startsWith("exam:")) {
    const eid = args.exam.slice(5);
    const { data } = await db.from("exams").select("id").eq("id", eid).eq("status", "published").maybeSingle();
    return data ? [eid] : [];
  }
  if (args.exam.startsWith("type:")) {
    const { data } = await db
      .from("exams")
      .select("id, exam_classes ( class_id )")
      .eq("status", "published")
      .eq("session_id", args.sessionId)
      .eq("exam_type", args.exam.slice(5));
    return (data ?? [])
      .filter((e) => (e.exam_classes as { class_id: string }[]).length === 0 || (e.exam_classes as { class_id: string }[]).some((c) => c.class_id === args.classId))
      .map((e) => e.id as string);
  }
  return [];
}

/** Resolve a visitor's choice (a real exam id, or just an exam type for a year) to a published result. */
export async function findPublishedByChoice(args: { sessionId: string; classId: string; exam: string; roll: number }): Promise<Marksheet | null> {
  const ids = await resolveExamIdsForChoice(args);
  for (const examId of ids) {
    const sheet = await findPublishedByRoll({ examId, classId: args.classId, roll: args.roll });
    if (sheet) return sheet;
  }
  return null;
}

export interface SearchMatchSummary {
  examId: string;
  token: string;
  studentCode: string;
  roll: number;
  name: string;
  className: string;
  sectionName: string;
  classPosition: number | null;
  gpa: number | null;
  grade: string | null;
  totalMarks: number | null;
  fullMarks: number | null;
  status: string;
}

/** Universal search across published exam results by Roll Number, Student ID (student_code), or Name, optionally filtered by Section. */
export async function searchPublishedByQuery(args: {
  sessionId: string;
  classId: string;
  sectionId?: string;
  exam: string;
  query: string;
}): Promise<SearchMatchSummary[]> {
  const q = args.query.trim().replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
  if (!q) return [];
  const ids = await resolveExamIdsForChoice(args);
  if (ids.length === 0) return [];

  const db = supabaseAdmin();
  let queryBuilder = db
    .from("results")
    .select(
      "exam_id, status, total_marks, full_marks, gpa, grade, class_position, section_position, verify_token, enrollments!inner ( roll, class_id, section_id, sections ( name, name_bn ), classes ( name, name_bn ), students!inner ( student_code, name, name_bn ) )",
    )
    .in("exam_id", ids)
    .eq("is_published", true)
    .eq("enrollments.class_id", args.classId);
  if (args.sectionId) queryBuilder = queryBuilder.eq("enrollments.section_id", args.sectionId);
  const { data } = await queryBuilder.limit(400);

  const ql = q.toLowerCase();
  const isPureRoll = /^\d{1,5}$/.test(q);
  const matches: SearchMatchSummary[] = [];

  for (const r of (data ?? []) as unknown as {
    exam_id: string;
    status: string;
    total_marks: number | null;
    full_marks: number | null;
    gpa: number | null;
    grade: string | null;
    class_position: number | null;
    section_position: number | null;
    verify_token: string;
    enrollments: {
      roll: number;
      sections: { name: string; name_bn: string | null };
      classes: { name: string; name_bn: string | null };
      students: { student_code: string; name: string; name_bn: string | null };
    };
  }[]) {
    const stu = r.enrollments.students;
    const rollMatch = isPureRoll && r.enrollments.roll === Number(q);
    const codeMatch = stu.student_code.toLowerCase() === ql;
    const nameMatch = !isPureRoll && (stu.name.toLowerCase().includes(ql) || (stu.name_bn ?? "").toLowerCase().includes(ql));
    if (!rollMatch && !codeMatch && !nameMatch) continue;

    const held = r.status === "withheld";
    matches.push({
      examId: r.exam_id,
      token: r.verify_token,
      studentCode: stu.student_code,
      roll: r.enrollments.roll,
      name: stu.name_bn || stu.name,
      className: r.enrollments.classes.name_bn || r.enrollments.classes.name,
      sectionName: cleanSectionName(r.enrollments.sections?.name, r.enrollments.sections?.name_bn),
      classPosition: held ? null : args.sectionId ? r.section_position : r.class_position,
      gpa: held || r.gpa == null ? null : Number(r.gpa),
      grade: held ? null : r.grade,
      totalMarks: held || r.total_marks == null ? null : Number(r.total_marks),
      fullMarks: held || r.full_marks == null ? null : Number(r.full_marks),
      status: r.status,
    });
  }

  return matches.sort((a, b) => (a.classPosition ?? 1e9) - (b.classPosition ?? 1e9) || a.roll - b.roll);
}

export interface MeritBoardSubject {
  id: string;
  name: string;
}

export interface MeritBoardRow {
  resultId: string;
  examId: string;
  token: string | null;
  roll: number;
  studentCode: string;
  name: string;
  sectionName: string;
  meritPosition: number | null;
  status: "pass" | "fail" | "incomplete" | "withheld";
  totalMarks: number | null;
  fullMarks: number | null;
  percent: number | null;
  gpa: number | null;
  grade: string | null;
  scores: Record<
    string,
    {
      total: number | null;
      fullMarks?: number | null;
      grade?: string | null;
      gp?: number | null;
      absent: boolean;
      passed: boolean | null;
      parts?: { kind: string; marks: number | null; full: number; absent: boolean }[];
    }
  >;
}

export interface MeritBoardData {
  selectedExamId: string | null;
  selectedExamName: string;
  selectedSessionName: string;
  selectedClassId: string | null;
  selectedClassName: string;
  selectedSectionId: string | null;
  selectedSectionName: string | null;
  availableSections: { id: string; name: string }[];
  subjects: MeritBoardSubject[];
  rows: MeritBoardRow[];
}

/** Loads ranked merit list (1st, 2nd, 3rd...) + subject-wise marks for the public results website, with cascading Class -> Section support. */
export async function getPublicMeritBoard(args: {
  examId?: string;
  classId?: string;
  sectionId?: string;
  includeTokens?: boolean;
  requireClassSelection?: boolean;
}): Promise<MeritBoardData | null> {
  const db = supabaseAdmin();
  const { data: pubExams } = await db
    .from("exams")
    .select("id, name, name_bn, session_id, academic_sessions ( name ), exam_classes ( class_id )")
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(20);

  const list = (pubExams ?? []) as unknown as {
    id: string;
    name: string;
    name_bn: string | null;
    session_id: string;
    academic_sessions: { name: string } | null;
    exam_classes: { class_id: string }[];
  }[];
  if (list.length === 0) return null;

  // Pick requested exam, or the latest published exam that actually contains published result rows
  let pickedExam = args.examId ? list.find((e) => e.id === args.examId) : undefined;
  if (!pickedExam) {
    const { data: nonEmpty } = await db
      .from("results")
      .select("exam_id")
      .in("exam_id", list.map((e) => e.id))
      .eq("is_published", true)
      .limit(200);
    const hasRowsSet = new Set((nonEmpty ?? []).map((x) => x.exam_id as string));
    pickedExam = list.find((e) => hasRowsSet.has(e.id)) ?? list[0];
  }

  // Strictly derive allowed classes and sections from actual published results in this exam (no extra unused/empty items)
  const { data: scopeRows } = await db
    .from("results")
    .select(
      "enrollments!inner ( class_id, section_id, classes!inner ( id, name, name_bn, is_active ), sections!inner ( id, name, name_bn, is_active ) )",
    )
    .eq("exam_id", pickedExam.id)
    .eq("is_published", true)
    .limit(5000);

  const publishedClassNames = new Map<string, string>();
  const sectionsByClass = new Map<string, Map<string, string>>();
  for (const sr of (scopeRows ?? []) as unknown as {
    enrollments: {
      class_id: string;
      section_id: string;
      classes: { id: string; name: string; name_bn: string | null; is_active: boolean } | null;
      sections: { id: string; name: string; name_bn: string | null; is_active: boolean } | null;
    };
  }[]) {
    const enr = sr.enrollments;
    if (!enr || enr.classes?.is_active === false) continue;
    publishedClassNames.set(enr.class_id, enr.classes ? enr.classes.name_bn || enr.classes.name : "");
    if (enr.sections && enr.sections.is_active !== false && !isInternalSection(enr.sections.name)) {
      if (!sectionsByClass.has(enr.class_id)) sectionsByClass.set(enr.class_id, new Map());
      sectionsByClass.get(enr.class_id)!.set(enr.section_id, enr.sections.name_bn || enr.sections.name);
    }
  }

  const publishedClassIds = [...publishedClassNames.keys()];
  const selectedClassId: string | null =
    args.classId && publishedClassNames.has(args.classId)
      ? args.classId
      : args.requireClassSelection
        ? null
        : (publishedClassIds[0] ?? null);
  const selectedClassName = selectedClassId ? (publishedClassNames.get(selectedClassId) ?? "") : "";

  if (!selectedClassId) {
    return {
      selectedExamId: pickedExam.id,
      selectedExamName: pickedExam.name_bn || pickedExam.name,
      selectedSessionName: pickedExam.academic_sessions?.name ?? "",
      selectedClassId: null,
      selectedClassName: "",
      selectedSectionId: null,
      selectedSectionName: null,
      availableSections: [],
      subjects: [],
      rows: [],
    };
  }
  const availableSections = [...(sectionsByClass.get(selectedClassId)?.entries() ?? [])]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const pickedSection = args.sectionId ? availableSections.find((s) => s.id === args.sectionId) : undefined;
  const selectedSectionId = pickedSection?.id ?? null;
  const selectedSectionName = pickedSection?.name ?? null;

  let resQuery = db
    .from("results")
    .select(
      "id, exam_id, enrollment_id, status, total_marks, full_marks, percent, gpa, grade, class_position, section_position, verify_token, enrollments!inner ( id, class_id, section_id, roll, sections ( name, name_bn ), students!inner ( student_code, name, name_bn ) ), result_subjects ( subject_id, total, full_marks, grade, gp, absent, passed, subjects ( id, name, name_bn, display_order ) )",
    )
    .eq("exam_id", pickedExam.id)
    .eq("is_published", true)
    .eq("enrollments.class_id", selectedClassId);
  if (selectedSectionId) resQuery = resQuery.eq("enrollments.section_id", selectedSectionId);
  const { data: rawRows } = await resQuery.limit(500);

  const enrIdsForParts = ((rawRows ?? []) as unknown as { enrollment_id: string; status: string }[])
    .filter((r) => r.status !== "withheld")
    .map((r) => r.enrollment_id);

  const partsByEnrSub = new Map<string, { kind: string; marks: number | null; full: number; absent: boolean }[]>();
  if (enrIdsForParts.length > 0) {
    const [{ data: esMeta }, { data: meRows }] = await Promise.all([
      db
        .from("exam_subjects")
        .select("subject_id, exam_components ( component_id, full_marks, subject_components ( kind, display_order ) )")
        .eq("exam_id", pickedExam.id),
      db
        .from("mark_entries")
        .select("enrollment_id, subject_id, component_id, marks, status")
        .eq("exam_id", pickedExam.id)
        .in("enrollment_id", enrIdsForParts),
    ]);
    const markByKey = new Map<string, { marks: number | null; status: string }>();
    for (const m of meRows ?? []) {
      markByKey.set(`${m.enrollment_id}|${m.subject_id}|${m.component_id}`, {
        marks: m.marks == null ? null : Number(m.marks),
        status: String(m.status),
      });
    }
    const compDefsBySub = new Map<string, { componentId: string; kind: string; full: number; order: number }[]>();
    for (const es of (esMeta ?? []) as unknown as {
      subject_id: string;
      exam_components: { component_id: string; full_marks: number; subject_components: { kind: string; display_order: number } | null }[];
    }[]) {
      const list = (es.exam_components ?? [])
        .map((ec) => ({
          componentId: ec.component_id,
          kind: String(ec.subject_components?.kind ?? "total"),
          full: Number(ec.full_marks),
          order: ec.subject_components?.display_order ?? 0,
        }))
        .sort((a, b) => a.order - b.order);
      compDefsBySub.set(es.subject_id, list);
    }
    for (const eid of enrIdsForParts) {
      for (const [sid, defs] of compDefsBySub.entries()) {
        if (defs.length === 0) continue;
        partsByEnrSub.set(
          `${eid}|${sid}`,
          defs.map((d) => {
            const mv = markByKey.get(`${eid}|${sid}|${d.componentId}`);
            return {
              kind: d.kind,
              marks: mv?.marks ?? null,
              full: d.full,
              absent: mv?.status === "absent",
            };
          }),
        );
      }
    }
  }

  const subjectMap = new Map<string, { id: string; name: string; order: number }>();
  const built: MeritBoardRow[] = [];

  for (const r of (rawRows ?? []) as unknown as {
    id: string;
    exam_id: string;
    enrollment_id: string;
    status: "pass" | "fail" | "incomplete" | "withheld";
    total_marks: number | null;
    full_marks: number | null;
    percent: number | null;
    gpa: number | null;
    grade: string | null;
    class_position: number | null;
    section_position: number | null;
    verify_token: string;
    enrollments: {
      roll: number;
      sections: { name: string; name_bn: string | null };
      students: { student_code: string; name: string; name_bn: string | null };
    };
    result_subjects: {
      subject_id: string;
      total: number | null;
      full_marks: number | null;
      grade: string | null;
      gp: number | null;
      absent: boolean;
      passed: boolean | null;
      subjects: { id: string; name: string; name_bn: string | null; display_order: number } | null;
    }[];
  }[]) {
    const held = r.status === "withheld";
    const scores: MeritBoardRow["scores"] = {};
    if (!held) {
      for (const rs of r.result_subjects ?? []) {
        const sid = rs.subjects?.id ?? rs.subject_id;
        if (rs.subjects) {
          subjectMap.set(sid, { id: sid, name: rs.subjects.name_bn || rs.subjects.name, order: rs.subjects.display_order ?? 0 });
        }
        scores[sid] = {
          total: rs.total == null ? null : Number(rs.total),
          fullMarks: rs.full_marks == null ? null : Number(rs.full_marks),
          grade: rs.grade ?? null,
          gp: rs.gp == null ? null : Number(rs.gp),
          absent: !!rs.absent,
          passed: rs.passed ?? null,
          parts: partsByEnrSub.get(`${r.enrollment_id}|${sid}`),
        };
      }
    }

    built.push({
      resultId: r.id,
      examId: r.exam_id,
      token: args.includeTokens !== false ? r.verify_token : null,
      roll: r.enrollments.roll,
      studentCode: r.enrollments.students.student_code,
      name: r.enrollments.students.name_bn || r.enrollments.students.name,
      sectionName: cleanSectionName(r.enrollments.sections?.name, r.enrollments.sections?.name_bn),
      meritPosition: held || r.status === "fail" ? null : selectedSectionId ? r.section_position : r.class_position,
      status: r.status,
      totalMarks: held || r.total_marks == null ? null : Number(r.total_marks),
      fullMarks: held || r.full_marks == null ? null : Number(r.full_marks),
      percent: held || r.percent == null ? null : Number(r.percent),
      gpa: held || r.gpa == null ? null : Number(r.gpa),
      grade: held ? null : r.grade,
      scores,
    });
  }

  const rankWeight = (st: MeritBoardRow["status"]) => (st === "pass" ? 0 : st === "fail" ? 1 : 2);
  built.sort((a, b) => {
    const wa = rankWeight(a.status);
    const wb = rankWeight(b.status);
    if (wa !== wb) return wa - wb;
    if (a.meritPosition != null && b.meritPosition != null && a.meritPosition !== b.meritPosition) {
      return a.meritPosition - b.meritPosition;
    }
    if ((b.totalMarks ?? -1) !== (a.totalMarks ?? -1)) return (b.totalMarks ?? -1) - (a.totalMarks ?? -1);
    return a.roll - b.roll;
  });

  // Ensure pass students without pre-populated class_position still show clear 1st, 2nd, 3rd merit ranks
  let nextPos = 1;
  for (const row of built) {
    if (row.status === "pass") {
      if (row.meritPosition == null) row.meritPosition = nextPos;
      nextPos = row.meritPosition + 1;
    }
  }

  const subjects = [...subjectMap.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)).map(({ id, name }) => ({ id, name }));

  return {
    selectedExamId: pickedExam.id,
    selectedExamName: pickedExam.name_bn || pickedExam.name,
    selectedSessionName: pickedExam.academic_sessions?.name ?? "",
    selectedClassId,
    selectedClassName,
    selectedSectionId,
    selectedSectionName,
    availableSections,
    subjects,
    rows: built,
  };
}