import { linkOrCreateGuardian, linkStudentGuardian } from "./guardians";
import { computeAndStoreResults } from "./results";
import { createSection, createSubject } from "./setup";
import { chunk, must, ServiceError, type Db } from "./util";

export interface QuickComponentSpec {
  subjectId: string;
  componentId: string;
  subjectName: string;
  kind: string;
  fullMarks: number;
  isCustom?: boolean;
}

export interface QuickLoadedContext {
  examId: string | "new";
  examAllowDecimal: boolean;
  examPassPercent: number;
  classId: string;
  sections: { id: string; name: string }[];
  pickedSectionId: string | null;
  columns: QuickComponentSpec[];
  students: {
    enrollmentId: string;
    studentId: string;
    roll: number;
    studentCode: string;
    name: string;
    fatherName: string;
    phone: string;
  }[];
  marks: Record<string, string>; // `${enrollmentId}|${componentId}` -> number or "A"
}

const ABSENT_INPUTS = new Set(["a", "ab", "absent", "অনু", "অনু.", "অনুপস্থিত"]);
const bnToLatin = (s: string) => s.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));

export type QuickComponentKind = "mcq" | "cq" | "practical" | "viva" | "total";
const VALID_KINDS = new Set<QuickComponentKind>(["mcq", "cq", "practical", "viva", "total"]);
const KIND_LABEL_BN: Record<QuickComponentKind, string> = {
  mcq: "MCQ",
  cq: "CQ",
  practical: "ব্যবহারিক",
  viva: "মৌখিক",
  total: "মোট",
};

function normKind(raw: string | undefined | null): QuickComponentKind {
  const k = String(raw ?? "total").trim().toLowerCase();
  return VALID_KINDS.has(k as QuickComponentKind) ? (k as QuickComponentKind) : "total";
}

/** Loads existing sections, subjects, admitted students & marks for the Express Result Builder. */
export async function loadQuickResultContext(
  db: Db,
  a: { examId?: string | null; sessionId: string; classId: string; sectionId?: string | null },
): Promise<QuickLoadedContext> {
  const [{ data: secRows }, { data: subRows }] = await Promise.all([
    db.from("sections").select("id, name, name_bn").eq("class_id", a.classId).eq("is_active", true).order("name"),
    db
      .from("subjects")
      .select("id, name, name_bn, display_order, subject_components ( id, kind, default_full_marks, display_order, is_active )")
      .eq("class_id", a.classId)
      .eq("is_active", true)
      .order("display_order"),
  ]);

  const allSecRows = (secRows ?? []) as { id: string; name: string; name_bn: string | null }[];
  const visibleSections = allSecRows.filter((s) => String(s.name).trim() !== "__none__");
  const noneSecRow = allSecRows.find((s) => String(s.name).trim() === "__none__") ?? null;

  const sections = visibleSections.map((s) => ({ id: s.id, name: s.name_bn || s.name }));
  let pickedSectionId: string | null = null;
  let querySectionId: string | null = null;

  if (a.sectionId === "none") {
    pickedSectionId = "none";
    querySectionId = noneSecRow?.id ?? null;
  } else if (a.sectionId && sections.some((s) => s.id === a.sectionId)) {
    pickedSectionId = a.sectionId;
    querySectionId = a.sectionId;
  } else if (sections.length > 0) {
    pickedSectionId = sections[0].id;
    querySectionId = sections[0].id;
  } else if (noneSecRow) {
    pickedSectionId = "none";
    querySectionId = noneSecRow.id;
  } else {
    pickedSectionId = "none";
    querySectionId = null;
  }

  let examAllowDecimal = false;
  let examPassPercent = 33;
  const examCompMap = new Map<string, Map<string, number>>(); // subjectId -> Map<componentId, full_marks>
  const validExamId = a.examId && a.examId !== "new" ? a.examId : null;

  if (validExamId) {
    const { data: ex } = await db.from("exams").select("id, allow_decimal, default_pass_percent").eq("id", validExamId).maybeSingle();
    if (ex) {
      examAllowDecimal = !!ex.allow_decimal;
      examPassPercent = Number(ex.default_pass_percent ?? 33);
      const { data: esRows } = await db
        .from("exam_subjects")
        .select("subject_id, exam_components ( component_id, full_marks )")
        .eq("exam_id", validExamId);
      for (const es of (esRows ?? []) as unknown as { subject_id: string; exam_components: { component_id: string; full_marks: number }[] }[]) {
        const cmap = new Map<string, number>();
        for (const ec of es.exam_components ?? []) {
          cmap.set(ec.component_id, Number(ec.full_marks));
        }
        if (cmap.size > 0) examCompMap.set(es.subject_id, cmap);
      }
    }
  }

  const columns: QuickComponentSpec[] = [];
  for (const s of (subRows ?? []) as unknown as {
    id: string;
    name: string;
    name_bn: string | null;
    subject_components: { id: string; kind: string; default_full_marks: number; display_order: number; is_active: boolean }[];
  }[]) {
    const examComps = examCompMap.get(s.id);
    const chosen = (s.subject_components ?? [])
      .filter((c) => (examComps ? examComps.has(c.id) : c.is_active))
      .sort((x, y) => x.display_order - y.display_order);
    for (const c of chosen) {
      columns.push({
        subjectId: s.id,
        componentId: c.id,
        subjectName: s.name_bn || s.name,
        kind: c.kind,
        fullMarks: examComps?.get(c.id) ?? Number(c.default_full_marks),
      });
    }
  }

  let students: QuickLoadedContext["students"] = [];
  const marks: Record<string, string> = {};

  if (querySectionId) {
    const { data: enrRows } = await db
      .from("enrollments")
      .select("id, roll, students!inner ( id, student_code, name, name_bn, father_name, student_guardians ( guardians ( phone ) ) )")
      .eq("session_id", a.sessionId)
      .eq("section_id", querySectionId)
      .eq("is_active", true)
      .order("roll");

    students = ((enrRows ?? []) as unknown as {
      id: string;
      roll: number;
      students: {
        id: string;
        student_code: string;
        name: string;
        name_bn: string | null;
        father_name: string | null;
        student_guardians: { guardians: { phone: string | null } | null }[];
      };
    }[]).map((e) => ({
      enrollmentId: e.id,
      studentId: e.students.id,
      roll: e.roll,
      studentCode: e.students.student_code,
      name: e.students.name_bn || e.students.name,
      fatherName: e.students.father_name ?? "",
      phone: e.students.student_guardians?.[0]?.guardians?.phone ?? "",
    }));

    if (validExamId && students.length > 0) {
      const enrIds = students.map((x) => x.enrollmentId);
      const { data: markRows } = await db
        .from("mark_entries")
        .select("enrollment_id, component_id, marks, status")
        .eq("exam_id", validExamId)
        .in("enrollment_id", enrIds);
      for (const m of markRows ?? []) {
        const k = `${m.enrollment_id}|${m.component_id}`;
        if (m.status === "absent") marks[k] = "A";
        else if (m.status === "value" && m.marks != null) marks[k] = String(m.marks);
      }
    }
  }

  return {
    examId: validExamId ?? "new",
    examAllowDecimal,
    examPassPercent,
    classId: a.classId,
    sections,
    pickedSectionId,
    columns,
    students,
    marks,
  };
}

export interface QuickSaveColumnInput {
  key: string;
  subjectId?: string | null;
  componentId?: string | null;
  subjectName: string;
  kind: string;
  fullMarks: number;
}

export interface QuickSaveStudentInput {
  enrollmentId?: string | null;
  roll: number;
  name: string;
  studentCode?: string;
  fatherName?: string;
  phone?: string;
  marks: Record<string, string>; // key = column.key -> number | "A" | ""
}

export interface QuickSavePayload {
  examId: string | "new";
  newExamName?: string;
  newExamType?: string;
  passPercent: number;
  allowDecimal: boolean;
  sessionId: string;
  classId: string | "new";
  newClassName?: string;
  sectionId: string | "new" | "none";
  newSectionName?: string;
  columns: QuickSaveColumnInput[];
  students: QuickSaveStudentInput[];
  publishLive: boolean;
  userId: string;
}

/**
 * Saves (and optionally immediately computes + publishes live) an entire class/section's results in one shot.
 * Supports creating a new class inline, creating a custom section or storing without a visible section ("none"),
 * inline subjects/components (including MCQ/CQ), and newly added students (auto-generating Student IDs when omitted).
 */
export async function saveQuickResultSheet(db: Db, a: QuickSavePayload) {
  const validRows = a.students.filter(
    (s) => s.name.trim() !== "" || Object.values(s.marks ?? {}).some((m) => String(m ?? "").trim() !== ""),
  );
  if (validRows.length === 0) throw new ServiceError("কমপক্ষে একজন শিক্ষার্থীর রোল, নাম ও নম্বর লিখুন।");
  if (a.columns.length === 0) throw new ServiceError("কমপক্ষে একটি বিষয় ও পূর্ণমান যোগ করুন।");

  const seenRolls = new Set<number>();
  for (const row of validRows) {
    if (!Number.isInteger(row.roll) || row.roll < 1) throw new ServiceError(`রোল নম্বর '${row.roll}' সঠিক নয় — ১ বা তার বেশি পূর্ণসংখ্যা দিন।`);
    if (!row.name.trim()) throw new ServiceError(`রোল ${row.roll}-এর নাম খালি রাখা যাবে না (নম্বর লিখলে নামও লিখুন)।`);
    if (seenRolls.has(row.roll)) throw new ServiceError(`রোল ${row.roll} একাধিক সারিতে লেখা হয়েছে — প্রতিটি শিক্ষার্থীর রোল আলাদা হতে হবে।`);
    seenRolls.add(row.roll);
  }
  for (const col of a.columns) {
    if (!col.subjectName.trim()) throw new ServiceError("সব বিষয়ের নাম লিখুন।");
    if (!(Number(col.fullMarks) > 0 && Number(col.fullMarks) <= 1000)) {
      throw new ServiceError(`'${col.subjectName}' বিষয়ের পূর্ণমান ১ থেকে ১০০০-এর মধ্যে দিন।`);
    }
  }

  const keysWithAnyMark = new Set<string>();
  for (const r of validRows) {
    for (const [k, v] of Object.entries(r.marks ?? {})) {
      if (String(v ?? "").trim() !== "") keysWithAnyMark.add(k);
    }
  }
  const activeColumns = keysWithAnyMark.size > 0 ? a.columns.filter((c) => keysWithAnyMark.has(c.key)) : a.columns;
  if (a.publishLive && keysWithAnyMark.size === 0) {
    throw new ServiceError("লাইভ প্রকাশের আগে কমপক্ষে একটি বিষয়ে নম্বর (অথবা অনুপস্থিত হলে A) লিখুন।");
  }

  // 0. Resolve or create Class
  let resolvedClassId = a.classId;
  let resolvedClassName = "";
  if (resolvedClassId === "new" || !resolvedClassId) {
    const clsName = (a.newClassName ?? "").trim();
    if (clsName.length < 1) throw new ServiceError("নতুন শ্রেণির নাম লিখুন (যেমন: ষষ্ঠ বা Class 6)।");
    const { data: existingCls } = await db
      .from("classes")
      .select("id, name, name_bn, is_active")
      .or(`name.ilike.${clsName.replace(/[%_,]/g, "")},name_bn.ilike.${clsName.replace(/[%_,]/g, "")}`)
      .limit(1)
      .maybeSingle();
    if (existingCls) {
      resolvedClassId = existingCls.id as string;
      resolvedClassName = (existingCls.name_bn || existingCls.name) as string;
      if (!existingCls.is_active) await db.from("classes").update({ is_active: true }).eq("id", resolvedClassId);
    } else {
      const { data: maxRow } = await db.from("classes").select("display_order").order("display_order", { ascending: false }).limit(1).maybeSingle();
      const nextOrd = Number(maxRow?.display_order ?? 0) + 1;
      const insCls = must(
        await db
          .from("classes")
          .insert({
            name: clsName,
            name_bn: clsName,
            display_order: nextOrd,
            eval_type: "gpa",
            is_active: true,
            created_by: a.userId,
          })
          .select("id, name, name_bn")
          .single(),
      );
      resolvedClassId = insCls.id as string;
      resolvedClassName = (insCls.name_bn || insCls.name) as string;
    }
  } else {
    const cls = must(await db.from("classes").select("id, name, name_bn").eq("id", resolvedClassId).single());
    resolvedClassName = (cls.name_bn || cls.name) as string;
  }

  // 1. Resolve or create Section ("none" uses internal hidden __none__ placeholder so /results hides Section selector cleanly)
  let sectionId = a.sectionId;
  let sectionName = "";
  if (sectionId === "none") {
    const { data: noneSec } = await db
      .from("sections")
      .select("id, is_active")
      .eq("class_id", resolvedClassId)
      .eq("name", "__none__")
      .limit(1)
      .maybeSingle();
    if (noneSec) {
      sectionId = noneSec.id as string;
      if (!noneSec.is_active) await db.from("sections").update({ is_active: true }).eq("id", sectionId);
    } else {
      sectionId = await createSection(db, { classId: resolvedClassId, name: "__none__", createdBy: a.userId });
    }
    sectionName = "";
  } else if (sectionId === "new" || !sectionId) {
    const secName = (a.newSectionName ?? "").trim();
    if (!secName || secName === "__none__") {
      throw new ServiceError("নতুন শাখার নাম লিখুন অথবা 'আলাদা শাখা নেই (শুধু শ্রেণি)' নির্বাচন করুন।");
    }
    const { data: existingSec } = await db
      .from("sections")
      .select("id, name, name_bn, is_active")
      .eq("class_id", resolvedClassId)
      .ilike("name", secName)
      .limit(1)
      .maybeSingle();
    if (existingSec) {
      sectionId = existingSec.id as string;
      sectionName = (existingSec.name_bn || existingSec.name) as string;
      if (!existingSec.is_active) await db.from("sections").update({ is_active: true }).eq("id", sectionId);
    } else {
      sectionId = await createSection(db, { classId: resolvedClassId, name: secName, nameBn: secName, createdBy: a.userId });
      sectionName = secName;
    }
  } else {
    const sec = must(await db.from("sections").select("id, name, name_bn").eq("id", sectionId).single());
    sectionName = String(sec.name).trim() === "__none__" ? "" : ((sec.name_bn || sec.name) as string);
  }

  // 2. Resolve or create Subjects + Components (grouped per subject so MCQ/CQ/Practical/Viva stay together)
  const { data: existingSubs } = await db
    .from("subjects")
    .select("id, name, name_bn, subject_components ( id, kind, default_full_marks, display_order, is_active )")
    .eq("class_id", resolvedClassId);

  type SubCompRow = { id: string; kind: string; default_full_marks: number; display_order: number; is_active: boolean };
  type ExistingSub = {
    id: string;
    name: string;
    name_bn: string | null;
    subject_components: SubCompRow[];
  };
  const classSubs = (existingSubs ?? []) as unknown as ExistingSub[];
  const subById = new Map(classSubs.map((s) => [s.id, s]));

  interface SubjectGroup {
    groupKey: string;
    subjectId: string | null;
    subjectName: string;
    items: { key: string; componentId: string | null; kind: QuickComponentKind; fullMarks: number }[];
  }
  const groupList: SubjectGroup[] = [];
  const groupByKey = new Map<string, SubjectGroup>();

  for (const col of activeColumns) {
    const cleanSubName = col.subjectName.trim();
    const kind = normKind(col.kind);
    const fullMarks = Number(col.fullMarks);
    const validSubId = col.subjectId && subById.has(col.subjectId) ? col.subjectId : null;
    const matchedByName = classSubs.find(
      (s) => s.name.trim().toLowerCase() === cleanSubName.toLowerCase() || (s.name_bn ?? "").trim().toLowerCase() === cleanSubName.toLowerCase(),
    );
    const resolvedSubId = validSubId ?? matchedByName?.id ?? null;
    const groupKey = resolvedSubId ? `id:${resolvedSubId}` : `name:${cleanSubName.toLowerCase()}`;

    let grp = groupByKey.get(groupKey);
    if (!grp) {
      grp = { groupKey, subjectId: resolvedSubId, subjectName: cleanSubName, items: [] };
      groupByKey.set(groupKey, grp);
      groupList.push(grp);
    }
    if (grp.items.some((it) => it.kind === kind)) {
      throw new ServiceError(`'${cleanSubName}' বিষয়ে '${KIND_LABEL_BN[kind]}' অংশ একাধিকবার যোগ করা যাবে না।`);
    }
    grp.items.push({ key: col.key, componentId: col.componentId || null, kind, fullMarks });
  }

  const resolvedCols: { key: string; subjectId: string; componentId: string; subjectName: string; kind: QuickComponentKind; fullMarks: number }[] = [];
  let nextOrder = classSubs.length + 1;

  for (const grp of groupList) {
    let subId = grp.subjectId;
    let subObj = subId ? subById.get(subId) : undefined;

    if (!subObj) {
      subId = await createSubject(db, {
        classId: resolvedClassId,
        name: grp.subjectName,
        nameBn: grp.subjectName,
        order: nextOrder++,
        components: grp.items.map((it) => ({ kind: it.kind, full: it.fullMarks })),
        createdBy: a.userId,
      });
      const createdComps = must(
        await db.from("subject_components").select("id, kind, default_full_marks, display_order, is_active").eq("subject_id", subId),
      ) as SubCompRow[];
      subObj = {
        id: subId,
        name: grp.subjectName,
        name_bn: grp.subjectName,
        subject_components: createdComps,
      };
      classSubs.push(subObj);
      subById.set(subId, subObj);
    } else {
      await db.from("subjects").update({ is_active: true, updated_by: a.userId }).eq("id", subObj.id);
      subId = subObj.id;
    }

    for (let idx = 0; idx < grp.items.length; idx++) {
      const it = grp.items[idx];
      let comp =
        (it.componentId ? subObj.subject_components.find((c) => c.id === it.componentId && c.kind === it.kind) : undefined) ??
        subObj.subject_components.find((c) => c.kind === it.kind);

      if (comp) {
        if (!comp.is_active) {
          await db.from("subject_components").update({ is_active: true, updated_by: a.userId }).eq("id", comp.id);
          comp.is_active = true;
        }
      } else {
        const orderNum =
          subObj.subject_components.reduce((m, c) => Math.max(m, c.display_order ?? 0), -1) + 1 + idx;
        const insComp = must(
          await db
            .from("subject_components")
            .insert({
              subject_id: subId,
              kind: it.kind,
              default_full_marks: it.fullMarks,
              display_order: orderNum,
              created_by: a.userId,
            })
            .select("id, kind, default_full_marks, display_order, is_active")
            .single(),
        ) as SubCompRow;
        subObj.subject_components.push(insComp);
        comp = insComp;
      }

      resolvedCols.push({
        key: it.key,
        subjectId: subId,
        componentId: comp.id,
        subjectName: grp.subjectName,
        kind: it.kind,
        fullMarks: it.fullMarks,
      });
    }
  }

  // 3. Resolve or create Exam and link Class + Subjects
  let examId = a.examId;
  let examName = "";
  if (examId === "new" || !examId) {
    const nm = (a.newExamName ?? "").trim();
    if (nm.length < 2) throw new ServiceError("নতুন পরীক্ষার নাম লিখুন (যেমন: অর্ধবার্ষিক পরীক্ষা ২০২৬)।");
    const ex = must(
      await db
        .from("exams")
        .insert({
          session_id: a.sessionId,
          name: nm,
          name_bn: nm,
          exam_type: (a.newExamType ?? "").trim() || "Unit/Term",
          default_pass_percent: a.passPercent,
          pass_mode: "total",
          allow_decimal: a.allowDecimal,
          status: "mark_collection",
          created_by: a.userId,
        })
        .select("id, name, name_bn")
        .single(),
    );
    examId = ex.id as string;
    examName = (ex.name_bn || ex.name) as string;
  } else {
    const ex = must(
      await db
        .from("exams")
        .select("id, name, name_bn, status, template_version")
        .eq("id", examId)
        .single(),
    );
    examName = (ex.name_bn || ex.name) as string;
    await db
      .from("exams")
      .update({
        allow_decimal: a.allowDecimal,
        default_pass_percent: a.passPercent,
        template_version: Number(ex.template_version ?? 1) + 1,
        updated_by: a.userId,
      })
      .eq("id", examId);
  }

  await db.from("exam_classes").upsert({ exam_id: examId, class_id: resolvedClassId }, { onConflict: "exam_id,class_id", ignoreDuplicates: true });

  const uniqueSubIds = [...new Set(resolvedCols.map((c) => c.subjectId))];
  const { data: existingEs } = await db.from("exam_subjects").select("id, subject_id").eq("exam_id", examId).in("subject_id", uniqueSubIds);
  const esBySub = new Map((existingEs ?? []).map((x) => [x.subject_id as string, x.id as string]));

  for (const sid of uniqueSubIds) {
    if (!esBySub.has(sid)) {
      const ins = must(await db.from("exam_subjects").insert({ exam_id: examId, subject_id: sid }).select("id").single());
      esBySub.set(sid, ins.id as string);
    }
  }
  const activeCompIdsBySub = new Map<string, Set<string>>();
  for (const rc of resolvedCols) {
    const esId = esBySub.get(rc.subjectId)!;
    if (!activeCompIdsBySub.has(rc.subjectId)) activeCompIdsBySub.set(rc.subjectId, new Set());
    activeCompIdsBySub.get(rc.subjectId)!.add(rc.componentId);

    const { data: existingEc } = await db
      .from("exam_components")
      .select("id")
      .eq("exam_subject_id", esId)
      .eq("component_id", rc.componentId)
      .maybeSingle();
    if (existingEc) {
      await db.from("exam_components").update({ full_marks: rc.fullMarks }).eq("id", existingEc.id);
    } else {
      await db.from("exam_components").insert({ exam_subject_id: esId, component_id: rc.componentId, full_marks: rc.fullMarks });
    }
  }

  // Remove stale exam_components (e.g., if a subject was converted from single 'total' to 'cq + mcq')
  const staleCompIds: string[] = [];
  for (const sid of uniqueSubIds) {
    const esId = esBySub.get(sid)!;
    const keepSet = activeCompIdsBySub.get(sid) ?? new Set();
    const { data: allEc } = await db.from("exam_components").select("id, component_id").eq("exam_subject_id", esId);
    const toDeleteIds: string[] = [];
    for (const ec of (allEc ?? []) as { id: string; component_id: string }[]) {
      if (!keepSet.has(ec.component_id)) {
        toDeleteIds.push(ec.id);
        staleCompIds.push(ec.component_id);
      }
    }
    if (toDeleteIds.length > 0) {
      await db.from("exam_components").delete().in("id", toDeleteIds);
    }
  }

  // Remove empty/dropped exam_subjects for this class in this exam that have no marks anywhere in the exam
  if (keysWithAnyMark.size > 0) {
    const classSubIds = classSubs.map((s) => s.id);
    if (classSubIds.length > 0) {
      const { data: allClassEs } = await db
        .from("exam_subjects")
        .select("id, subject_id")
        .eq("exam_id", examId)
        .in("subject_id", classSubIds);
      const removedEs = (allClassEs ?? []).filter((es) => !uniqueSubIds.includes(es.subject_id as string));
      for (const es of removedEs) {
        const { count } = await db
          .from("mark_entries")
          .select("id", { count: "exact", head: true })
          .eq("exam_id", examId)
          .eq("subject_id", es.subject_id as string);
        if ((count ?? 0) === 0) {
          await db.from("exam_components").delete().eq("exam_subject_id", es.id as string);
          await db.from("exam_subjects").delete().eq("id", es.id as string);
        }
      }
    }
  }

  // 4. Resolve or create Students + Enrollments (auto-generating Student ID when left empty)
  const sess = must(await db.from("academic_sessions").select("name").eq("id", a.sessionId).single());
  const { data: existingCodes } = await db.from("students").select("student_code").like("student_code", `${sess.name}%`).order("student_code", { ascending: false }).limit(500);
  const usedCodeSet = new Set((existingCodes ?? []).map((x) => String(x.student_code)));
  let nextSeq =
    (existingCodes ?? []).reduce((max, x) => {
      const tail = Number(String(x.student_code).slice(String(sess.name).length));
      return Number.isFinite(tail) ? Math.max(max, tail) : max;
    }, 0) + 1;
  const allocCode = () => {
    while (true) {
      const candidate = `${sess.name}${String(nextSeq++).padStart(4, "0")}`;
      if (!usedCodeSet.has(candidate)) {
        usedCodeSet.add(candidate);
        return candidate;
      }
    }
  };

  const { data: currentSectionEnrs } = await db
    .from("enrollments")
    .select("id, roll, student_id, students ( id, name, name_bn, student_code )")
    .eq("session_id", a.sessionId)
    .eq("section_id", sectionId);
  const enrByRoll = new Map<number, { id: string; studentId: string; roll: number }>();
  const enrById = new Map<string, { id: string; studentId: string; roll: number }>();
  const enrByCode = new Map<string, { id: string; studentId: string; roll: number }>();
  for (const e of (currentSectionEnrs ?? []) as unknown as {
    id: string;
    roll: number;
    student_id: string;
    students: { student_code: string } | null;
  }[]) {
    const item = { id: e.id, studentId: e.student_id, roll: e.roll };
    enrByRoll.set(e.roll, item);
    enrById.set(e.id, item);
    if (e.students?.student_code) enrByCode.set(e.students.student_code.trim().toLowerCase(), item);
  }

  const rowEnrollmentIds: string[] = [];
  for (const row of validRows) {
    const cleanName = row.name.trim();
    const codeKey = (row.studentCode ?? "").trim().toLowerCase();
    const matched =
      (row.enrollmentId ? enrById.get(row.enrollmentId) : undefined) ??
      (codeKey ? enrByCode.get(codeKey) : undefined) ??
      enrByRoll.get(row.roll);

    if (matched) {
      const patch: Record<string, unknown> = {
        name: cleanName,
        name_bn: cleanName,
        updated_by: a.userId,
      };
      if (row.fatherName?.trim()) patch.father_name = row.fatherName.trim();
      await db.from("students").update(patch).eq("id", matched.studentId);

      // Update roll on enrollment only if this student's roll was edited cleanly without colliding
      if ("roll" in matched && matched.roll !== row.roll && !enrByRoll.has(row.roll)) {
        await db.from("enrollments").update({ roll: row.roll, is_active: true, updated_by: a.userId }).eq("id", matched.id);
      } else {
        await db.from("enrollments").update({ is_active: true, updated_by: a.userId }).eq("id", matched.id);
      }
      rowEnrollmentIds.push(matched.id);
      continue;
    }

    // Create new Student + Enrollment cleanly without needing any pre-created user or manual ID
    let chosenCode = row.studentCode?.trim() || allocCode();
    if (row.studentCode?.trim()) {
      const { data: dupCode } = await db.from("students").select("id").eq("student_code", chosenCode).maybeSingle();
      if (dupCode) {
        chosenCode = allocCode();
      }
    }

    const stu = must(
      await db
        .from("students")
        .insert({
          student_code: chosenCode,
          name: cleanName,
          name_bn: cleanName,
          father_name: row.fatherName?.trim() || null,
          created_by: a.userId,
        })
        .select("id")
        .single(),
    );
    const enr = must(
      await db
        .from("enrollments")
        .insert({
          student_id: stu.id,
          session_id: a.sessionId,
          class_id: resolvedClassId,
          section_id: sectionId,
          roll: row.roll,
          created_by: a.userId,
        })
        .select("id")
        .single(),
    );
    if (row.phone?.trim()) {
      const g = await linkOrCreateGuardian(db, {
        name: row.fatherName?.trim() || "অভিভাবক",
        phone: row.phone.trim(),
        whatsapp: row.phone.trim(),
        createdBy: a.userId,
      });
      await linkStudentGuardian(db, stu.id as string, g.guardianId);
    }
    rowEnrollmentIds.push(enr.id as string);
  }

  // 5. Validate & Upsert Marks
  if (staleCompIds.length > 0 && rowEnrollmentIds.length > 0) {
    for (const part of chunk(rowEnrollmentIds, 200)) {
      await db.from("mark_entries").delete().eq("exam_id", examId).in("enrollment_id", part).in("component_id", staleCompIds);
    }
  }

  const toUpsert: {
    exam_id: string;
    enrollment_id: string;
    subject_id: string;
    component_id: string;
    marks: number | null;
    status: "value" | "absent";
    created_by: string;
    updated_by: string;
  }[] = [];

  for (let i = 0; i < validRows.length; i++) {
    const row = validRows[i];
    const enrollmentId = rowEnrollmentIds[i];
    for (const rc of resolvedCols) {
      const raw = String(row.marks[rc.key] ?? "").trim();
      if (!raw) {
        await db
          .from("mark_entries")
          .delete()
          .eq("exam_id", examId)
          .eq("enrollment_id", enrollmentId)
          .eq("subject_id", rc.subjectId)
          .eq("component_id", rc.componentId);
        continue;
      }
      if (ABSENT_INPUTS.has(raw.toLowerCase())) {
        toUpsert.push({
          exam_id: examId,
          enrollment_id: enrollmentId,
          subject_id: rc.subjectId,
          component_id: rc.componentId,
          marks: null,
          status: "absent",
          created_by: a.userId,
          updated_by: a.userId,
        });
        continue;
      }
      const n = Number(bnToLatin(raw).replace(/,/g, "."));
      if (!Number.isFinite(n) || n < 0 || n > rc.fullMarks || (!a.allowDecimal && !Number.isInteger(n))) {
        throw new ServiceError(
          `রোল ${row.roll} (${row.name}) · ${rc.subjectName}: ০ থেকে ${rc.fullMarks}-এর মধ্যে সঠিক ${a.allowDecimal ? "সংখ্যা" : "পূর্ণসংখ্যা"} অথবা A লিখুন।`,
        );
      }
      toUpsert.push({
        exam_id: examId,
        enrollment_id: enrollmentId,
        subject_id: rc.subjectId,
        component_id: rc.componentId,
        marks: n,
        status: "value",
        created_by: a.userId,
        updated_by: a.userId,
      });
    }
  }

  for (const part of chunk(toUpsert, 500)) {
    must(await db.from("mark_entries").upsert(part, { onConflict: "exam_id,enrollment_id,subject_id,component_id" }).select("id"));
  }

  const subStatus = a.publishLive ? "approved" : "draft";
  const now = new Date().toISOString();
  must(
    await db
      .from("subject_submissions")
      .upsert(
        uniqueSubIds.map((sid) => ({
          exam_id: examId,
          class_id: resolvedClassId,
          section_id: sectionId,
          subject_id: sid,
          status: subStatus,
          ...(a.publishLive ? { submitted_by: a.userId, submitted_at: now, approved_by: a.userId, approved_at: now } : {}),
          created_by: a.userId,
          updated_by: a.userId,
        })),
        { onConflict: "exam_id,section_id,subject_id" },
      )
      .select("id"),
  );

  // 6. Compute Merit Positions + Live Publish if requested
  let topRankers: { meritPosition: number; roll: number; studentCode: string; name: string; gpa: number | null; totalMarks: number | null }[] = [];
  if (a.publishLive) {
    await computeAndStoreResults(db, examId, { userId: a.userId, fourthSubject: true });
    must(await db.from("results").update({ is_published: true, published_at: now, updated_by: a.userId }).eq("exam_id", examId).select("id"));
    must(await db.from("exams").update({ status: "published", updated_by: a.userId }).eq("id", examId).select("id").single());

    const { data: topRows } = await db
      .from("results")
      .select("section_position, class_position, gpa, total_marks, enrollments!inner ( roll, section_id, students ( name_bn, name, student_code ) )")
      .eq("exam_id", examId)
      .eq("enrollments.section_id", sectionId)
      .eq("status", "pass")
      .order("section_position", { ascending: true })
      .limit(3);
    topRankers = ((topRows ?? []) as unknown as {
      section_position: number | null;
      class_position: number | null;
      gpa: number | null;
      total_marks: number | null;
      enrollments: { roll: number; students: { name_bn: string | null; name: string; student_code: string } };
    }[]).map((r, i) => ({
      meritPosition: r.section_position ?? r.class_position ?? i + 1,
      roll: r.enrollments.roll,
      studentCode: r.enrollments.students.student_code,
      name: r.enrollments.students.name_bn || r.enrollments.students.name,
      gpa: r.gpa == null ? null : Number(r.gpa),
      totalMarks: r.total_marks == null ? null : Number(r.total_marks),
    }));
  }

  return {
    examId,
    examName,
    sessionId: a.sessionId,
    classId: resolvedClassId,
    className: resolvedClassName,
    sectionId: a.sectionId === "none" ? "none" : sectionId,
    rawSectionId: sectionId,
    sectionName,
    studentsSaved: validRows.length,
    subjectsCount: uniqueSubIds.length,
    marksSaved: toUpsert.length,
    published: a.publishLive,
    topRankers,
  };
}
