import { computeResult, computeSubject, rank } from "./engine";
import type {
  GradeScaleItem,
  OverallOptions,
  OverallResult,
  PassMode,
  SubjectResult,
  TieBreaker,
} from "./types";

export interface ExamSubjectConfig {
  subjectId: string;
  optional: boolean;
  passPercent: number;
  passMode: PassMode;
  components: { componentId: string; key: string; full: number; passPercent?: number }[];
}

export interface StoredMark {
  enrollmentId: string;
  subjectId: string;
  componentId: string;
  marks: number | null;
  status: "value" | "absent" | "missing_confirmed";
}

export interface StudentRef {
  enrollmentId: string;
  roll: number;
  sectionId: string;
}

export interface ComputedStudent {
  enrollmentId: string;
  subjects: SubjectResult[];
  overall: OverallResult;
  classPosition: number | null;
  sectionPosition: number | null;
}

/**
 * Computes every student's result for an exam.
 * `withheld` enrollments are never ranked and are reported as "withheld".
 * A missing entry (never entered) and a confirmed-missing entry both give "incomplete".
 */
export function computeExam(args: {
  subjects: ExamSubjectConfig[];
  students: StudentRef[];
  marks: StoredMark[];
  scale: GradeScaleItem[];
  options: OverallOptions;
  tieBreakers?: TieBreaker[];
  withheld?: Set<string>;
  /** Group-specific subjects: return false when a subject does not apply to a student. */
  applicable?: (enrollmentId: string, subjectId: string) => boolean;
}): ComputedStudent[] {
  const idx = new Map<string, StoredMark>();
  for (const m of args.marks) idx.set(`${m.enrollmentId}|${m.subjectId}|${m.componentId}`, m);

  const computed = args.students.map((s) => {
    const own = args.subjects.filter((sub) => !args.applicable || args.applicable(s.enrollmentId, sub.subjectId));
    const subjects = own.map((sub) =>
      computeSubject(
        {
          id: sub.subjectId,
          optional: sub.optional,
          passPercent: sub.passPercent,
          passMode: sub.passMode,
          components: sub.components.map((c) => {
            const m = idx.get(`${s.enrollmentId}|${sub.subjectId}|${c.componentId}`);
            return {
              key: c.key,
              full: c.full,
              passPercent: c.passPercent,
              marks: m && m.status === "value" ? m.marks : null,
              absent: m?.status === "absent",
            };
          }),
        },
        args.scale,
      ),
    );
    let overall = computeResult(subjects, args.options, args.scale);
    if (args.withheld?.has(s.enrollmentId)) overall = { ...overall, status: "withheld" };
    return { s, subjects, overall };
  });

  const toRank = (list: typeof computed) =>
    rank(
      list.map((c) => ({
        id: c.s.enrollmentId,
        status: c.overall.status,
        totalMarks: c.overall.totalMarks,
        gpa: c.overall.gpa,
        roll: c.s.roll,
      })),
      args.tieBreakers,
    );

  const classPos = new Map(toRank(computed).map((r) => [r.id, r.position]));
  const sectionPos = new Map<string, number | null>();
  for (const sectionId of new Set(args.students.map((s) => s.sectionId))) {
    for (const r of toRank(computed.filter((c) => c.s.sectionId === sectionId))) sectionPos.set(r.id, r.position);
  }

  return computed.map((c) => ({
    enrollmentId: c.s.enrollmentId,
    subjects: c.subjects,
    overall: c.overall,
    classPosition: classPos.get(c.s.enrollmentId) ?? null,
    sectionPosition: sectionPos.get(c.s.enrollmentId) ?? null,
  }));
}
