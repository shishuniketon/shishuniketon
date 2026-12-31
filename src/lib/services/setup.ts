import { normalizeBdPhone } from "@/lib/messaging/whatsapp";
import { provisionGuardianLogin, provisionOrResetGuardianLogin, provisionStudentLogin } from "./accounts";
import { assignStudentGuardian, findMatchingGuardian, linkOrCreateGuardian, linkStudentGuardian } from "./guardians";
import { must, ServiceError, type Db } from "./util";

export function isMissingColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === "42703" || err.code === "PGRST204" || /column .* does not exist|could not find the .* column|schema cache/i.test(err.message ?? "");
}

export async function createSection(db: Db, a: { classId: string; name: string; nameBn?: string; createdBy?: string }) {
  const r = must(
    await db.from("sections").insert({ class_id: a.classId, name: a.name.trim(), name_bn: a.nameBn?.trim() || null, created_by: a.createdBy ?? null }).select("id").single(),
  );
  return r.id as string;
}

export interface ComponentSpec {
  kind: "mcq" | "cq" | "practical" | "viva" | "total";
  full: number;
}

export async function createSubject(
  db: Db,
  a: { classId: string; groupId?: string | null; name: string; nameBn?: string; code?: string; isOptional?: boolean; order?: number; components: ComponentSpec[]; createdBy?: string },
) {
  if (a.components.length === 0) throw new ServiceError("A subject needs at least one component");
  if (new Set(a.components.map((c) => c.kind)).size !== a.components.length) throw new ServiceError("Each component type can be used once");
  if (a.components.some((c) => !(c.full > 0))) throw new ServiceError("Full marks must be greater than 0");

  const s = must(
    await db
      .from("subjects")
      .insert({
        class_id: a.classId,
        group_id: a.groupId ?? null,
        name: a.name.trim(),
        name_bn: a.nameBn?.trim() || null,
        code: a.code?.trim() || null,
        is_optional: a.isOptional ?? false,
        display_order: a.order ?? 0,
        created_by: a.createdBy ?? null,
      })
      .select("id")
      .single(),
  );
  const { error } = await db.from("subject_components").insert(
    a.components.map((c, i) => ({ subject_id: s.id, kind: c.kind, default_full_marks: c.full, display_order: i, created_by: a.createdBy ?? null })),
  );
  if (error) {
    await db.from("subjects").delete().eq("id", s.id); // nothing references it yet
    throw new ServiceError(error.message);
  }
  return s.id as string;
}

/** Subjects are never deleted. Open exams stop including them and templates are versioned. */
export async function deactivateSubject(db: Db, subjectId: string) {
  must(await db.from("subjects").update({ is_active: false }).eq("id", subjectId).select("id").single());
  await bumpOpenExamsForSubject(db, subjectId);
}

export async function bumpOpenExamsForSubject(db: Db, subjectId: string) {
  const ex = must(await db.from("exam_subjects").select("exam_id, exams!inner(status, template_version)").eq("subject_id", subjectId).eq("exams.status", "mark_collection"));
  for (const row of ex as unknown as { exam_id: string; exams: { template_version: number } }[]) {
    await db.from("exams").update({ template_version: row.exams.template_version + 1 }).eq("id", row.exam_id);
  }
}

export interface StudentRow {
  roll: number;
  name: string;
  nameBn?: string;
  father?: string;
  mother?: string;
  guardianName?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  gender?: string;
}

export interface ImportResult {
  ok: boolean;
  errors: { row: number; message: string }[];
  created: number;
  linkedExisting?: number;
}

/** Validates the whole list first. Nothing is inserted unless every row is valid. */
export async function importStudents(
  db: Db,
  a: { sessionId: string; classId: string; sectionId: string; groupId?: string | null; rows: StudentRow[]; createdBy?: string },
): Promise<ImportResult> {
  const errors: ImportResult["errors"] = [];
  const seen = new Set<number>();
  a.rows.forEach((r, i) => {
    const n = i + 1;
    if (!r.name?.trim()) errors.push({ row: n, message: "Name is blank" });
    if (!Number.isInteger(r.roll) || r.roll < 1) errors.push({ row: n, message: "Roll must be a positive whole number" });
    else if (seen.has(r.roll)) errors.push({ row: n, message: `Roll ${r.roll} is duplicated in the file` });
    seen.add(r.roll);
  });

  const existing = must(await db.from("enrollments").select("roll").eq("session_id", a.sessionId).eq("class_id", a.classId).eq("section_id", a.sectionId));
  const taken = new Set((existing as { roll: number }[]).map((e) => e.roll));
  a.rows.forEach((r, i) => {
    if (taken.has(r.roll)) errors.push({ row: i + 1, message: `Roll ${r.roll} already exists in this section` });
  });
  if (errors.length || a.rows.length === 0) return { ok: false, errors, created: 0 };

  const sess = must(await db.from("academic_sessions").select("name").eq("id", a.sessionId).single());
  const last = must(await db.from("students").select("student_code").like("student_code", `${sess.name}%`).order("student_code", { ascending: false }).limit(1));
  let seq = last?.[0] ? Number(String(last[0].student_code).slice(String(sess.name).length)) || 0 : 0;

  const studentRows = a.rows.map((r) => ({
    student_code: `${sess.name}${String(++seq).padStart(4, "0")}`,
    name: r.name.trim(),
    name_bn: r.nameBn?.trim() || null,
    father_name: r.father?.trim() || null,
    mother_name: r.mother?.trim() || null,
    gender: r.gender?.trim() || null,
    created_by: a.createdBy ?? null,
  }));
  const students = must(await db.from("students").insert(studentRows).select("id, student_code"));
  const byCode = new Map((students as { id: string; student_code: string }[]).map((s) => [s.student_code, s.id]));

  const { error: ee } = await db.from("enrollments").insert(
    studentRows.map((s, i) => ({
      student_id: byCode.get(s.student_code),
      session_id: a.sessionId,
      class_id: a.classId,
      section_id: a.sectionId,
      group_id: a.groupId ?? null,
      roll: a.rows[i].roll,
      created_by: a.createdBy ?? null,
    })),
  );
  if (ee) {
    await db.from("students").delete().in("id", [...byCode.values()]); // roll back: no enrollments reference them yet
    throw new ServiceError(ee.message);
  }

  const withGuardian = a.rows
    .map((r, i) => ({ r, code: studentRows[i].student_code }))
    .filter((x) => x.r.guardianName?.trim() || x.r.phone?.trim() || x.r.father?.trim() || x.r.mother?.trim() || x.r.email?.trim());
  let linkedExisting = 0;
  for (const x of withGuardian) {
    const studentId = byCode.get(x.code);
    if (!studentId) continue;
    const gRes = await linkOrCreateGuardian(db, {
      name: x.r.guardianName?.trim() || x.r.father?.trim() || x.r.mother?.trim() || "অভিভাবক",
      phone: x.r.phone?.trim() || null,
      whatsapp: x.r.whatsapp?.trim() || x.r.phone?.trim() || null,
      email: x.r.email?.trim() || null,
      createdBy: a.createdBy ?? null,
    });
    if (gRes.linkedExisting) linkedExisting++;
    await linkStudentGuardian(db, studentId, gRes.guardianId);
  }
  return { ok: true, errors: [], created: a.rows.length, linkedExisting };
}

// ---------------------------------------------------------------- classes, sections, groups & sessions
export async function createClass(
  db: Db,
  a: { name: string; nameBn?: string; displayOrder?: number; evalType: "gpa" | "marks" | "comment"; createdBy?: string },
) {
  const row = must(
    await db
      .from("classes")
      .insert({
        name: a.name.trim(),
        name_bn: a.nameBn?.trim() || null,
        display_order: a.displayOrder ?? 0,
        eval_type: a.evalType,
        created_by: a.createdBy ?? null,
      })
      .select("id")
      .single(),
  );
  return row.id as string;
}

export async function updateClass(
  db: Db,
  a: { id: string; name: string; nameBn?: string; displayOrder: number; evalType: "gpa" | "marks" | "comment"; isActive: boolean; updatedBy?: string },
) {
  must(
    await db
      .from("classes")
      .update({
        name: a.name.trim(),
        name_bn: a.nameBn?.trim() || null,
        display_order: a.displayOrder,
        eval_type: a.evalType,
        is_active: a.isActive,
        updated_by: a.updatedBy ?? null,
      })
      .eq("id", a.id)
      .select("id")
      .single(),
  );
}

export async function updateSection(db: Db, a: { id: string; name: string; nameBn?: string; isActive: boolean; updatedBy?: string }) {
  must(
    await db
      .from("sections")
      .update({ name: a.name.trim(), name_bn: a.nameBn?.trim() || null, is_active: a.isActive, updated_by: a.updatedBy ?? null })
      .eq("id", a.id)
      .select("id")
      .single(),
  );
}

/** 1-click quick setup: ensures every active class has at least one section ("A" / "ক"). */
export async function ensureDefaultSections(db: Db, createdBy?: string) {
  const classes = must(await db.from("classes").select("id").eq("is_active", true)) as { id: string }[];
  const sections = must(await db.from("sections").select("class_id").eq("is_active", true)) as { class_id: string }[];
  const has = new Set(sections.map((s) => s.class_id));
  const missing = classes.filter((c) => !has.has(c.id));
  let created = 0;
  for (const c of missing) {
    const existingInactive = must(await db.from("sections").select("id").eq("class_id", c.id).eq("name", "A").maybeSingle());
    if (existingInactive) {
      await db.from("sections").update({ is_active: true, name_bn: "ক", updated_by: createdBy ?? null }).eq("id", existingInactive.id);
    } else {
      await db.from("sections").insert({ class_id: c.id, name: "A", name_bn: "ক", is_active: true, created_by: createdBy ?? null });
    }
    created++;
  }
  return created;
}

export async function createGroup(db: Db, a: { name: string; nameBn?: string; createdBy?: string }) {
  const row = must(
    await db
      .from("groups")
      .insert({ name: a.name.trim(), name_bn: a.nameBn?.trim() || null, created_by: a.createdBy ?? null })
      .select("id")
      .single(),
  );
  return row.id as string;
}

export async function toggleGroupActive(db: Db, id: string, isActive: boolean, updatedBy?: string) {
  must(await db.from("groups").update({ is_active: isActive, updated_by: updatedBy ?? null }).eq("id", id).select("id").single());
}

export async function setCurrentSession(db: Db, sessionId: string, updatedBy?: string) {
  must(await db.from("academic_sessions").update({ is_current: false, updated_by: updatedBy ?? null }).eq("is_current", true).select("id"));
  must(await db.from("academic_sessions").update({ is_current: true, is_active: true, updated_by: updatedBy ?? null }).eq("id", sessionId).select("id").single());
}

export async function toggleSessionActive(db: Db, sessionId: string, isActive: boolean, updatedBy?: string) {
  const cur = must(await db.from("academic_sessions").select("is_current").eq("id", sessionId).single());
  if (cur.is_current && !isActive) throw new ServiceError("চলতি শিক্ষাবর্ষ নিষ্ক্রিয় করা যাবে না। আগে অন্য বছরকে চলতি করুন।");
  must(await db.from("academic_sessions").update({ is_active: isActive, updated_by: updatedBy ?? null }).eq("id", sessionId).select("id").single());
}

// ---------------------------------------------------------------- subject helpers
export async function reactivateSubject(db: Db, subjectId: string, updatedBy?: string) {
  must(await db.from("subjects").update({ is_active: true, updated_by: updatedBy ?? null }).eq("id", subjectId).select("id").single());
  await bumpOpenExamsForSubject(db, subjectId);
}

export async function updateSubject(
  db: Db,
  a: { id: string; name: string; nameBn?: string; code?: string; isOptional: boolean; order: number; components: ComponentSpec[]; updatedBy?: string },
) {
  if (a.components.length === 0) throw new ServiceError("কমপক্ষে একটি নম্বর অংশ দিতে হবে।");
  must(
    await db
      .from("subjects")
      .update({
        name: a.name.trim(),
        name_bn: a.nameBn?.trim() || null,
        code: a.code?.trim() || null,
        is_optional: a.isOptional,
        display_order: a.order,
        updated_by: a.updatedBy ?? null,
      })
      .eq("id", a.id)
      .select("id")
      .single(),
  );
  const existing = must(await db.from("subject_components").select("id, kind").eq("subject_id", a.id)) as { id: string; kind: string }[];
  const byKind = new Map(existing.map((e) => [e.kind, e.id]));
  const wanted = new Set(a.components.map((c) => c.kind));
  for (const e of existing) {
    if (!wanted.has(e.kind as ComponentSpec["kind"])) {
      await db.from("subject_components").update({ is_active: false, updated_by: a.updatedBy ?? null }).eq("id", e.id);
    }
  }
  for (let i = 0; i < a.components.length; i++) {
    const c = a.components[i];
    const id = byKind.get(c.kind);
    if (id) {
      await db.from("subject_components").update({ default_full_marks: c.full, is_active: true, display_order: i, updated_by: a.updatedBy ?? null }).eq("id", id);
    } else {
      await db.from("subject_components").insert({ subject_id: a.id, kind: c.kind, default_full_marks: c.full, display_order: i, is_active: true, created_by: a.updatedBy ?? null });
    }
  }
  await bumpOpenExamsForSubject(db, a.id);
}

type PresetSubject = { name: string; nameBn: string; code: string; components: ComponentSpec[]; isOptional?: boolean };

const PRESETS: Record<"pre" | "primary" | "junior" | "secondary", PresetSubject[]> = {
  pre: [
    { name: "Bangla", nameBn: "বাংলা", code: "101", components: [{ kind: "total", full: 100 }] },
    { name: "English", nameBn: "ইংরেজি", code: "102", components: [{ kind: "total", full: 100 }] },
    { name: "Math", nameBn: "গণিত", code: "103", components: [{ kind: "total", full: 100 }] },
    { name: "Drawing & Rhymes", nameBn: "চিত্রাঙ্কন ও ছড়া", code: "104", components: [{ kind: "total", full: 50 }] },
  ],
  primary: [
    { name: "Bangla", nameBn: "বাংলা", code: "101", components: [{ kind: "total", full: 100 }] },
    { name: "English", nameBn: "ইংরেজি", code: "107", components: [{ kind: "total", full: 100 }] },
    { name: "Mathematics", nameBn: "প্রাথমিক গণিত", code: "109", components: [{ kind: "total", full: 100 }] },
    { name: "Bangladesh and Global Studies", nameBn: "বাংলাদেশ ও বিশ্বপরিচয়", code: "150", components: [{ kind: "total", full: 100 }] },
    { name: "Primary Science", nameBn: "প্রাথমিক বিজ্ঞান", code: "127", components: [{ kind: "total", full: 100 }] },
    { name: "Religion & Moral Education", nameBn: "ধর্ম ও নৈতিক শিক্ষা", code: "111", components: [{ kind: "total", full: 100 }] },
  ],
  junior: [
    { name: "Bangla", nameBn: "বাংলা", code: "101", components: [{ kind: "mcq", full: 30 }, { kind: "cq", full: 70 }] },
    { name: "English", nameBn: "ইংরেজি", code: "107", components: [{ kind: "total", full: 100 }] },
    { name: "Mathematics", nameBn: "গণিত", code: "109", components: [{ kind: "mcq", full: 30 }, { kind: "cq", full: 70 }] },
    { name: "Science", nameBn: "বিজ্ঞান", code: "127", components: [{ kind: "mcq", full: 30 }, { kind: "cq", full: 70 }] },
    { name: "Bangladesh and Global Studies", nameBn: "বাংলাদেশ ও বিশ্বপরিচয়", code: "150", components: [{ kind: "mcq", full: 30 }, { kind: "cq", full: 70 }] },
    { name: "Religion & Moral Education", nameBn: "ধর্ম ও নৈতিক শিক্ষা", code: "111", components: [{ kind: "mcq", full: 30 }, { kind: "cq", full: 70 }] },
    { name: "ICT", nameBn: "তথ্য ও যোগাযোগ প্রযুক্তি", code: "154", components: [{ kind: "mcq", full: 25 }, { kind: "practical", full: 25 }] },
  ],
  secondary: [
    { name: "Bangla", nameBn: "বাংলা", code: "101", components: [{ kind: "mcq", full: 30 }, { kind: "cq", full: 70 }] },
    { name: "English", nameBn: "ইংরেজি", code: "107", components: [{ kind: "total", full: 100 }] },
    { name: "Mathematics", nameBn: "গণিত", code: "109", components: [{ kind: "mcq", full: 30 }, { kind: "cq", full: 70 }] },
    { name: "Religion & Moral Education", nameBn: "ধর্ম ও নৈতিক শিক্ষা", code: "111", components: [{ kind: "mcq", full: 30 }, { kind: "cq", full: 70 }] },
    { name: "ICT", nameBn: "তথ্য ও যোগাযোগ প্রযুক্তি", code: "154", components: [{ kind: "mcq", full: 25 }, { kind: "practical", full: 25 }] },
  ],
};

/** 1-click preset Bangladeshi school subjects for a class, skipping any already present by name. */
export async function seedDefaultSubjectsForClass(db: Db, classId: string, createdBy?: string) {
  const cls = must(await db.from("classes").select("name, display_order").eq("id", classId).single()) as { name: string; display_order: number };
  const existing = must(await db.from("subjects").select("name").eq("class_id", classId)) as { name: string }[];
  const have = new Set(existing.map((s) => s.name.trim().toLowerCase()));
  const n = cls.name.toLowerCase();
  const tier: keyof typeof PRESETS =
    /play|nursery|kg/.test(n) || cls.display_order <= 2
      ? "pre"
      : /1|2|3|4|5/.test(n) && !/10/.test(n)
        ? "primary"
        : /6|7|8/.test(n)
          ? "junior"
          : "secondary";

  let added = 0;
  for (let i = 0; i < PRESETS[tier].length; i++) {
    const p = PRESETS[tier][i];
    if (have.has(p.name.toLowerCase())) continue;
    await createSubject(db, {
      classId,
      name: p.name,
      nameBn: p.nameBn,
      code: p.code,
      isOptional: p.isOptional,
      order: i + 1,
      components: p.components,
      createdBy,
    });
    added++;
  }
  return added;
}

export interface CreateSingleStudentInput {
  sessionId: string;
  sectionId: string;
  groupId?: string | null;
  roll: number;
  name: string;
  nameBn?: string;
  father?: string;
  fatherPhone?: string;
  fatherOccupation?: string;
  mother?: string;
  motherPhone?: string;
  motherOccupation?: string;
  dateOfBirth?: string;
  gender?: string;
  bloodGroup?: string;
  religion?: string;
  nationality?: string;
  birthRegNo?: string;
  photoPath?: string;
  address?: string;
  permanentAddress?: string;
  previousSchool?: string;
  previousClass?: string;
  admissionDate?: string;
  admissionRemarks?: string;
  guardianName?: string;
  guardianRelation?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  existingGuardianId?: string | null;
  linkToExisting?: boolean;
  createStudentLogin?: boolean;
  createGuardianLogin?: boolean;
  resetExistingGuardianPassword?: boolean;
  createdBy?: string;
}

export async function createSingleStudent(db: Db, a: CreateSingleStudentInput) {
  const sec = must(
    await db.from("sections").select("id, name, name_bn, class_id, classes ( name, name_bn )").eq("id", a.sectionId).single(),
  ) as unknown as { id: string; name: string; name_bn: string | null; class_id: string; classes: { name: string; name_bn: string | null } };

  const dup = await db
    .from("enrollments")
    .select("id")
    .eq("session_id", a.sessionId)
    .eq("class_id", sec.class_id)
    .eq("section_id", a.sectionId)
    .eq("roll", a.roll)
    .maybeSingle();
  if (dup.data) throw new ServiceError(`এই শাখায় রোল ${a.roll} আগে থেকেই আছে।`);

  const sess = must(await db.from("academic_sessions").select("name").eq("id", a.sessionId).single());
  const last = must(await db.from("students").select("student_code").like("student_code", `${sess.name}%`).order("student_code", { ascending: false }).limit(1));
  const seq = last?.[0] ? (Number(String(last[0].student_code).slice(String(sess.name).length)) || 0) + 1 : 1;
  const code = `${sess.name}${String(seq).padStart(4, "0")}`;

  const coreStudentRow = {
    student_code: code,
    name: a.name.trim(),
    name_bn: a.nameBn?.trim() || null,
    father_name: a.father?.trim() || null,
    mother_name: a.mother?.trim() || null,
    date_of_birth: a.dateOfBirth || null,
    gender: a.gender?.trim() || null,
    birth_reg_no: a.birthRegNo?.trim() || null,
    photo_path: a.photoPath?.trim() || null,
    address: a.address?.trim() || null,
    created_by: a.createdBy ?? null,
  };
  const extendedStudentRow = {
    ...coreStudentRow,
    blood_group: a.bloodGroup?.trim() || null,
    religion: a.religion?.trim() || null,
    nationality: a.nationality?.trim() || "বাংলাদেশি",
    permanent_address: a.permanentAddress?.trim() || null,
    father_phone: a.fatherPhone?.trim() || null,
    father_occupation: a.fatherOccupation?.trim() || null,
    mother_phone: a.motherPhone?.trim() || null,
    mother_occupation: a.motherOccupation?.trim() || null,
    previous_school: a.previousSchool?.trim() || null,
    previous_class: a.previousClass?.trim() || null,
    admission_date: a.admissionDate?.trim() || new Date().toISOString().slice(0, 10),
    admission_remarks: a.admissionRemarks?.trim() || null,
  };

  let insertRes = await db.from("students").insert(extendedStudentRow).select("id").single();
  if (insertRes.error && isMissingColumnError(insertRes.error)) {
    insertRes = await db.from("students").insert(coreStudentRow).select("id").single();
  }
  const stu = must(insertRes);

  const { error: ee } = await db.from("enrollments").insert({
    student_id: stu.id,
    session_id: a.sessionId,
    class_id: sec.class_id,
    section_id: a.sectionId,
    group_id: a.groupId || null,
    roll: a.roll,
    created_by: a.createdBy ?? null,
  });
  if (ee) {
    await db.from("students").delete().eq("id", stu.id);
    throw new ServiceError(ee.message);
  }

  let guardian: { guardianId: string; guardianName: string; linkedExisting: boolean; hasLogin: boolean } | null = null;
  const resolvedPhone = a.phone?.trim() || a.fatherPhone?.trim() || a.motherPhone?.trim() || "";
  if (a.existingGuardianId || a.guardianName?.trim() || resolvedPhone || a.email?.trim() || a.father?.trim() || a.mother?.trim()) {
    guardian = await linkOrCreateGuardian(db, {
      existingGuardianId: a.existingGuardianId,
      linkToExisting: a.linkToExisting,
      name: a.guardianName?.trim() || a.father?.trim() || a.mother?.trim() || "অভিভাবক",
      phone: resolvedPhone || null,
      whatsapp: a.whatsapp?.trim() || resolvedPhone || null,
      email: a.email?.trim() || null,
      createdBy: a.createdBy ?? null,
    });
    await linkStudentGuardian(db, stu.id, guardian.guardianId, a.guardianRelation?.trim() || "guardian");
  }

  let studentLogin: { loginId: string; password: string } | undefined;
  if (a.createStudentLogin) {
    try {
      studentLogin = await provisionStudentLogin(db, stu.id as string, a.createdBy);
    } catch {
      // ignore auth creation errors so admission record remains intact
    }
  }

  let guardianLogin: { loginId: string; password?: string; alreadyActive?: boolean; mergedWithExisting?: boolean; note?: string } | undefined;
  if (a.createGuardianLogin && guardian) {
    if (guardian.hasLogin && !a.resetExistingGuardianPassword) {
      const loginPhone = normalizeBdPhone(resolvedPhone) ?? resolvedPhone;
      guardianLogin = {
        loginId: loginPhone || "মোবাইল নম্বর",
        alreadyActive: true,
        mergedWithExisting: guardian.linkedExisting,
      };
    } else if (guardian.hasLogin && a.resetExistingGuardianPassword) {
      try {
        const res = await provisionOrResetGuardianLogin(db, guardian.guardianId, a.createdBy);
        guardianLogin = { loginId: res.loginId, password: res.password, mergedWithExisting: res.mergedWithExisting };
      } catch {
        // leave soft
      }
    } else if (resolvedPhone) {
      try {
        const res = await provisionGuardianLogin(db, guardian.guardianId, a.createdBy);
        guardianLogin = { loginId: res.loginId, password: res.password, mergedWithExisting: res.mergedWithExisting };
      } catch {
        guardianLogin = {
          loginId: resolvedPhone,
          note: "সঠিক ১১ ডিজিটের মোবাইল নম্বর দিলে অভিভাবক লগইন তৈরি করা যাবে।",
        };
      }
    } else {
      guardianLogin = {
        loginId: "—",
        note: "অভিভাবকের মোবাইল নম্বর না দেওয়ায় লগইন তৈরি হয়নি।",
      };
    }
  }

  return {
    studentId: stu.id as string,
    studentCode: code,
    studentName: a.nameBn?.trim() || a.name.trim(),
    className: sec.classes.name_bn || sec.classes.name,
    sectionName: sec.name_bn || sec.name,
    sessionName: sess.name as string,
    roll: a.roll,
    guardian,
    studentLogin,
    guardianLogin,
  };
}

export async function updateStudentEnrollment(
  db: Db,
  a: {
    enrollmentId: string;
    studentId: string;
    roll: number;
    sectionId: string;
    groupId?: string | null;
    name: string;
    nameBn?: string;
    father?: string;
    fatherPhone?: string;
    fatherOccupation?: string;
    mother?: string;
    motherPhone?: string;
    motherOccupation?: string;
    dateOfBirth?: string;
    gender?: string;
    bloodGroup?: string;
    religion?: string;
    nationality?: string;
    birthRegNo?: string;
    photoPath?: string;
    address?: string;
    permanentAddress?: string;
    previousSchool?: string;
    previousClass?: string;
    admissionRemarks?: string;
    phone?: string;
    whatsapp?: string;
    email?: string;
    existingGuardianId?: string | null;
    updatedBy?: string;
  },
) {
  const sec = must(await db.from("sections").select("id, class_id").eq("id", a.sectionId).single());
  const cur = must(await db.from("enrollments").select("session_id").eq("id", a.enrollmentId).single());
  const dup = await db
    .from("enrollments")
    .select("id")
    .eq("session_id", cur.session_id)
    .eq("class_id", sec.class_id)
    .eq("section_id", a.sectionId)
    .eq("roll", a.roll)
    .neq("id", a.enrollmentId)
    .maybeSingle();
  if (dup.data) throw new ServiceError(`এই শাখায় রোল ${a.roll} অন্য শিক্ষার্থীর জন্য নির্ধারিত আছে।`);

  const corePatch: Record<string, unknown> = {
    name: a.name.trim(),
    name_bn: a.nameBn?.trim() || null,
    father_name: a.father?.trim() || null,
    mother_name: a.mother?.trim() || null,
    updated_by: a.updatedBy ?? null,
  };
  if (a.dateOfBirth !== undefined) corePatch.date_of_birth = a.dateOfBirth || null;
  if (a.gender !== undefined) corePatch.gender = a.gender?.trim() || null;
  if (a.birthRegNo !== undefined) corePatch.birth_reg_no = a.birthRegNo?.trim() || null;
  if (a.photoPath !== undefined && a.photoPath.trim()) corePatch.photo_path = a.photoPath.trim();
  if (a.address !== undefined) corePatch.address = a.address?.trim() || null;

  const extPatch: Record<string, unknown> = { ...corePatch };
  if (a.bloodGroup !== undefined) extPatch.blood_group = a.bloodGroup?.trim() || null;
  if (a.religion !== undefined) extPatch.religion = a.religion?.trim() || null;
  if (a.nationality !== undefined) extPatch.nationality = a.nationality?.trim() || null;
  if (a.permanentAddress !== undefined) extPatch.permanent_address = a.permanentAddress?.trim() || null;
  if (a.fatherPhone !== undefined) extPatch.father_phone = a.fatherPhone?.trim() || null;
  if (a.fatherOccupation !== undefined) extPatch.father_occupation = a.fatherOccupation?.trim() || null;
  if (a.motherPhone !== undefined) extPatch.mother_phone = a.motherPhone?.trim() || null;
  if (a.motherOccupation !== undefined) extPatch.mother_occupation = a.motherOccupation?.trim() || null;
  if (a.previousSchool !== undefined) extPatch.previous_school = a.previousSchool?.trim() || null;
  if (a.previousClass !== undefined) extPatch.previous_class = a.previousClass?.trim() || null;
  if (a.admissionRemarks !== undefined) extPatch.admission_remarks = a.admissionRemarks?.trim() || null;

  let stuUpdate = await db.from("students").update(extPatch).eq("id", a.studentId).select("id").single();
  if (stuUpdate.error && isMissingColumnError(stuUpdate.error)) {
    stuUpdate = await db.from("students").update(corePatch).eq("id", a.studentId).select("id").single();
  }
  must(stuUpdate);

  must(
    await db
      .from("enrollments")
      .update({
        class_id: sec.class_id,
        section_id: a.sectionId,
        group_id: a.groupId || null,
        roll: a.roll,
        updated_by: a.updatedBy ?? null,
      })
      .eq("id", a.enrollmentId)
      .select("id")
      .single(),
  );

  if (a.existingGuardianId) {
    await assignStudentGuardian(db, a.studentId, a.existingGuardianId);
  } else if (a.phone !== undefined || a.whatsapp !== undefined || a.email !== undefined) {
    const link = await db.from("student_guardians").select("guardian_id").eq("student_id", a.studentId).limit(1).maybeSingle();
    const matchByContact = await findMatchingGuardian(db, { phone: a.phone, whatsapp: a.whatsapp, email: a.email });
    if (link.data && matchByContact && matchByContact.id !== link.data.guardian_id) {
      await assignStudentGuardian(db, a.studentId, matchByContact.id);
    } else if (link.data) {
      await db
        .from("guardians")
        .update({
          phone: a.phone?.trim() || null,
          whatsapp: a.whatsapp?.trim() || a.phone?.trim() || null,
          email: a.email?.trim() || null,
          updated_by: a.updatedBy ?? null,
        })
        .eq("id", link.data.guardian_id);
    } else if (a.phone?.trim() || a.email?.trim()) {
      const gRes = await linkOrCreateGuardian(db, {
        name: a.father?.trim() || a.mother?.trim() || "অভিভাবক",
        phone: a.phone?.trim() || null,
        whatsapp: a.whatsapp?.trim() || a.phone?.trim() || null,
        email: a.email?.trim() || null,
        createdBy: a.updatedBy ?? null,
      });
      await linkStudentGuardian(db, a.studentId, gRes.guardianId);
    }
  }
}

export async function toggleStudentActive(db: Db, studentId: string, isActive: boolean, updatedBy?: string) {
  must(await db.from("students").update({ is_active: isActive, updated_by: updatedBy ?? null }).eq("id", studentId).select("id").single());
  await db.from("enrollments").update({ is_active: isActive, updated_by: updatedBy ?? null }).eq("student_id", studentId);
}

/** Year-end promotion: creates enrollments in the target session/section for chosen students with new rolls. */
export async function promoteStudents(
  db: Db,
  a: {
    targetSessionId: string;
    targetSectionId: string;
    targetGroupId?: string | null;
    items: { studentId: string; newRoll: number }[];
    createdBy?: string;
  },
) {
  if (a.items.length === 0) throw new ServiceError("কমপক্ষে একজন শিক্ষার্থী বাছাই করুন।");
  const rolls = a.items.map((x) => x.newRoll);
  if (new Set(rolls).size !== rolls.length) throw new ServiceError("নতুন রোল নম্বরে পুনরাবৃত্তি আছে। প্রতিটি শিক্ষার্থীর রোল আলাদা হতে হবে।");
  if (rolls.some((r) => !Number.isInteger(r) || r < 1)) throw new ServiceError("রোল নম্বর ১ বা তার বেশি পূর্ণসংখ্যা হতে হবে।");

  const sec = must(await db.from("sections").select("id, class_id").eq("id", a.targetSectionId).single());
  const existing = must(
    await db
      .from("enrollments")
      .select("student_id, roll")
      .eq("session_id", a.targetSessionId)
      .eq("section_id", a.targetSectionId),
  ) as { student_id: string; roll: number }[];
  const takenRolls = new Set(existing.map((e) => e.roll));
  for (const item of a.items) {
    if (takenRolls.has(item.newRoll)) throw new ServiceError(`লক্ষ্য শাখায় রোল ${item.newRoll} আগে থেকেই বরাদ্দ আছে।`);
  }
  const alreadyEnrolled = new Set(
    (
      must(
        await db
          .from("enrollments")
          .select("student_id")
          .eq("session_id", a.targetSessionId)
          .in("student_id", a.items.map((x) => x.studentId)),
      ) as { student_id: string }[]
    ).map((x) => x.student_id),
  );
  const toInsert = a.items.filter((x) => !alreadyEnrolled.has(x.studentId));
  if (toInsert.length === 0) throw new ServiceError("বাছাই করা শিক্ষার্থীরা ইতিমধ্যেই এই শিক্ষাবর্ষে ভর্তি আছে।");

  must(
    await db
      .from("enrollments")
      .insert(
        toInsert.map((item) => ({
          student_id: item.studentId,
          session_id: a.targetSessionId,
          class_id: sec.class_id,
          section_id: a.targetSectionId,
          group_id: a.targetGroupId || null,
          roll: item.newRoll,
          is_active: true,
          created_by: a.createdBy ?? null,
        })),
      )
      .select("id"),
  );
  return { promoted: toInsert.length, skipped: a.items.length - toInsert.length };
}

