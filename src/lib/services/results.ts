import { computeExam, type ExamSubjectConfig, type StoredMark } from "@/lib/grading/exam-results";
import { DEFAULT_GRADE_SCALE, type GradeScaleItem, type TieBreaker } from "@/lib/grading/types";
import { chunk, fetchAll, must, ServiceError, type Db } from "./util";

async function loadScale(db: Db, scaleId: string | null): Promise<GradeScaleItem[]> {
  const q = db.from("grade_scale_items").select("min_percent, grade, gp, is_fail, grade_scales!inner ( id, is_default )");
  const rows = (must(scaleId ? await q.eq("scale_id", scaleId) : await q.eq("grade_scales.is_default", true)) ?? []) as unknown as {
    min_percent: number;
    grade: string;
    gp: number;
    is_fail: boolean;
  }[];
  if (rows.length === 0) return DEFAULT_GRADE_SCALE;
  return rows.map((r) => ({ minPercent: Number(r.min_percent), grade: r.grade, gp: Number(r.gp), isFail: r.is_fail }));
}

async function loadSystemRules(db: Db): Promise<{ tieBreakers: TieBreaker[]; withholdOnFeeDue: boolean }> {
  try {
    const { data } = await db.from("system_settings").select("value").eq("key", "config").maybeSingle();
    const v = (data?.value ?? {}) as { tieBreakerOrder?: string; withholdResultOnFeeDue?: boolean };
    const tieBreakers: TieBreaker[] = v.tieBreakerOrder === "gpa_marks_roll" ? ["gpa", "total", "roll"] : ["total", "gpa", "roll"];
    return { tieBreakers, withholdOnFeeDue: !!v.withholdResultOnFeeDue };
  } catch {
    return { tieBreakers: ["total", "gpa", "roll"], withholdOnFeeDue: false };
  }
}

/** Calculates and stores results for every student of an exam. Safe to run repeatedly. */
export async function computeAndStoreResults(db: Db, examId: string, opts: { fourthSubject?: boolean; userId?: string } = {}) {
  const exam = must(await db.from("exams").select("id, session_id, scale_id, default_pass_percent, pass_mode").eq("id", examId).single());
  const [scale, rules] = await Promise.all([loadScale(db, exam.scale_id), loadSystemRules(db)]);
  const classes = must(await db.from("exam_classes").select("class_id, classes ( eval_type )").eq("exam_id", examId)) as unknown as { class_id: string; classes: { eval_type: string } }[];

  const es = must(
    await db
      .from("exam_subjects")
      .select("subject_id, pass_percent, pass_mode, subjects!inner ( class_id, group_id, is_optional, is_active ), exam_components ( component_id, full_marks, pass_percent, subject_components ( kind ) )")
      .eq("exam_id", examId)
      .eq("subjects.is_active", true),
  ) as unknown as {
    subject_id: string;
    pass_percent: number | null;
    pass_mode: "total" | "per_component" | null;
    subjects: { class_id: string; group_id: string | null; is_optional: boolean };
    exam_components: { component_id: string; full_marks: number; pass_percent: number | null; subject_components: { kind: string } }[];
  }[];

  const marksAll = await fetchAll<{ enrollment_id: string; subject_id: string; component_id: string; marks: number | null; status: string }>((f, t) =>
    db.from("mark_entries").select("enrollment_id, subject_id, component_id, marks, status").eq("exam_id", examId).order("id").range(f, t),
  );
  const existing = await fetchAll<{ id: string; enrollment_id: string; status: string; calc_version: number }>((f, t) =>
    db.from("results").select("id, enrollment_id, status, calc_version").eq("exam_id", examId).order("id").range(f, t),
  );
  const withheld = new Set(existing.filter((r) => r.status === "withheld").map((r) => r.enrollment_id));
  if (rules.withholdOnFeeDue) {
    try {
      const { data: dues } = await db.from("fee_invoices").select("enrollment_id").in("status", ["due", "partial"]);
      for (const d of (dues ?? []) as { enrollment_id: string }[]) withheld.add(d.enrollment_id);
    } catch {
      // ignore if fee_invoices table is not yet created
    }
  }
  const versionOf = new Map(existing.map((r) => [r.enrollment_id, r.calc_version]));

  let computed = 0;
  for (const cls of classes) {
    const students = must(
      await db.from("enrollments").select("id, roll, section_id, group_id").eq("session_id", exam.session_id).eq("class_id", cls.class_id).eq("is_active", true),
    ) as { id: string; roll: number; section_id: string; group_id: string | null }[];
    if (students.length === 0) continue;

    const configs: ExamSubjectConfig[] = es
      .filter((x) => x.subjects.class_id === cls.class_id)
      .map((x) => ({
        subjectId: x.subject_id,
        optional: x.subjects.is_optional,
        passPercent: Number(x.pass_percent ?? exam.default_pass_percent),
        passMode: x.pass_mode ?? exam.pass_mode,
        components: x.exam_components.map((c) => ({ componentId: c.component_id, key: c.subject_components.kind, full: Number(c.full_marks), passPercent: c.pass_percent == null ? undefined : Number(c.pass_percent) })),
      }));
    const groupOf = new Map(es.map((x) => [x.subject_id, x.subjects.group_id]));
    const enrGroup = new Map(students.map((s) => [s.id, s.group_id]));

    const ids = new Set(students.map((s) => s.id));
    const marks: StoredMark[] = marksAll
      .filter((m) => ids.has(m.enrollment_id))
      .map((m) => ({ enrollmentId: m.enrollment_id, subjectId: m.subject_id, componentId: m.component_id, marks: m.marks == null ? null : Number(m.marks), status: m.status as StoredMark["status"] }));

    // Use comment-only evaluation ONLY when no subject marks were entered for this class in this exam.
    if (cls.classes.eval_type === "comment" && (configs.length === 0 || marks.length === 0)) {
      const rows = students.map((s) => ({
        exam_id: examId,
        enrollment_id: s.id,
        status: withheld.has(s.id) ? "withheld" : "pass",
        calc_version: (versionOf.get(s.id) ?? 0) + 1,
        updated_by: opts.userId ?? null,
      }));
      for (const part of chunk(rows, 500)) {
        must(await db.from("results").upsert(part, { onConflict: "exam_id,enrollment_id" }).select("id"));
      }
      computed += rows.length;
      continue;
    }

    if (configs.length === 0) continue;

    const out = computeExam({
      subjects: configs,
      students: students.map((s) => ({ enrollmentId: s.id, roll: s.roll, sectionId: s.section_id })),
      marks,
      scale,
      options: { mode: cls.classes.eval_type === "marks" ? "marks" : "gpa", fourthSubjectEnabled: opts.fourthSubject !== false },
      tieBreakers: rules.tieBreakers,
      withheld,
      applicable: (e, s) => {
        const g = groupOf.get(s) ?? null;
        return g === null || g === (enrGroup.get(e) ?? null);
      },
    });

    const r4 = (n: number | null) => (n == null ? null : Math.round(n * 10000) / 10000);
    const resultRows = out.map((o) => ({
      exam_id: examId,
      enrollment_id: o.enrollmentId,
      total_marks: o.overall.status === "incomplete" ? null : o.overall.totalMarks,
      full_marks: o.overall.fullMarks,
      percent: o.overall.status === "incomplete" ? null : r4(o.overall.percent),
      gpa: o.overall.gpa,
      grade: o.overall.grade,
      status: o.overall.status,
      class_position: o.classPosition,
      section_position: o.sectionPosition,
      calc_version: (versionOf.get(o.enrollmentId) ?? 0) + 1,
      updated_by: opts.userId ?? null,
    }));
    const saved: { id: string; enrollment_id: string }[] = [];
    for (const part of chunk(resultRows, 500)) {
      saved.push(...(must(await db.from("results").upsert(part, { onConflict: "exam_id,enrollment_id" }).select("id, enrollment_id")) as { id: string; enrollment_id: string }[]));
    }
    const resultId = new Map(saved.map((s) => [s.enrollment_id, s.id]));
    for (const part of chunk(saved.map((s) => s.id), 200)) {
      must(await db.from("result_subjects").delete().in("result_id", part).select("id"));
    }
    const subRows = out.flatMap((o) =>
      o.subjects.map((s) => ({
        result_id: resultId.get(o.enrollmentId),
        subject_id: s.id,
        total: s.missing ? null : s.total,
        full_marks: s.full,
        percent: s.missing ? null : r4(s.percent),
        grade: s.grade,
        gp: s.gp,
        passed: s.missing ? null : s.passed,
        absent: s.absent,
        missing: s.missing,
      })),
    );
    for (const part of chunk(subRows, 1000)) must(await db.from("result_subjects").insert(part).select("id"));
    computed += out.length;
  }
  return { computed };
}

export async function setWithheld(db: Db, a: { examId: string; enrollmentId: string; withheld: boolean; userId?: string }) {
  const r = must(await db.from("results").select("id").eq("exam_id", a.examId).eq("enrollment_id", a.enrollmentId).maybeSingle());
  if (!r) throw new ServiceError("No result exists for this student yet. Approve the exam first");
  must(await db.from("results").update({ status: a.withheld ? "withheld" : "incomplete" }).eq("id", r.id).select("id").single());
  if (!a.withheld) await computeAndStoreResults(db, a.examId, { userId: a.userId });
}

/** Converts confirmed-missing or unentered mark entries for an incomplete student to "absent", then recalculates. */
export async function resolveMissingAsAbsent(db: Db, a: { examId: string; enrollmentId: string; userId?: string }) {
  const enr = must(await db.from("enrollments").select("class_id, group_id").eq("id", a.enrollmentId).single());
  const es = must(
    await db
      .from("exam_subjects")
      .select("subject_id, subjects!inner ( class_id, group_id, is_active ), exam_components ( component_id )")
      .eq("exam_id", a.examId)
      .eq("subjects.class_id", enr.class_id)
      .eq("subjects.is_active", true),
  ) as unknown as { subject_id: string; subjects: { group_id: string | null }; exam_components: { component_id: string }[] }[];

  const existing = must(
    await db.from("mark_entries").select("id, subject_id, component_id, status").eq("exam_id", a.examId).eq("enrollment_id", a.enrollmentId),
  ) as { id: string; subject_id: string; component_id: string; status: string }[];
  const byKey = new Map(existing.map((e) => [`${e.subject_id}|${e.component_id}`, e]));

  const upserts: { exam_id: string; enrollment_id: string; subject_id: string; component_id: string; marks: null; status: "absent"; created_by?: string; updated_by?: string }[] = [];
  for (const s of es) {
    if (s.subjects.group_id && s.subjects.group_id !== enr.group_id) continue;
    for (const c of s.exam_components) {
      const cur = byKey.get(`${s.subject_id}|${c.component_id}`);
      if (!cur || cur.status === "missing_confirmed") {
        upserts.push({
          exam_id: a.examId,
          enrollment_id: a.enrollmentId,
          subject_id: s.subject_id,
          component_id: c.component_id,
          marks: null,
          status: "absent",
          created_by: a.userId,
          updated_by: a.userId,
        });
      }
    }
  }
  if (upserts.length) {
    must(await db.from("mark_entries").upsert(upserts, { onConflict: "exam_id,enrollment_id,subject_id,component_id" }).select("id"));
  }
  await computeAndStoreResults(db, a.examId, { userId: a.userId });
}

