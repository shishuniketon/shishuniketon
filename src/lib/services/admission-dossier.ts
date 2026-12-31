import { getGuardianChildMap, type GuardianChildSummary } from "./guardians";
import { isMissingColumnError } from "./setup";
import type { Db } from "./util";

export interface StudentFullRecord {
  id: string;
  student_code: string;
  profile_id: string | null;
  name: string;
  name_bn: string | null;
  father_name: string | null;
  mother_name: string | null;
  date_of_birth: string | null;
  gender: string | null;
  birth_reg_no: string | null;
  photo_path: string | null;
  address: string | null;
  is_active: boolean;
  created_at: string;
  blood_group: string | null;
  religion: string | null;
  nationality: string | null;
  permanent_address: string | null;
  father_phone: string | null;
  father_occupation: string | null;
  mother_phone: string | null;
  mother_occupation: string | null;
  previous_school: string | null;
  previous_class: string | null;
  admission_date: string | null;
  admission_remarks: string | null;
}

export interface StudentAdmissionDossier {
  student: StudentFullRecord;
  enrollment: {
    id: string;
    roll: number;
    sessionId: string;
    sessionName: string;
    classId: string;
    className: string;
    sectionId: string;
    sectionName: string;
    groupId: string | null;
    groupName: string | null;
  } | null;
  guardian: {
    id: string;
    name: string;
    phone: string | null;
    whatsapp: string | null;
    email: string | null;
    relation: string | null;
    hasLogin: boolean;
    siblings: GuardianChildSummary[];
  } | null;
  applicationNo: string | null;
  resolvedPhotoUrl: string | null;
  subjects: { name: string; code: string | null; fullMarks: number; isOptional: boolean }[];
  fees: { kind: string; name: string; amount: number }[];
}

const CORE_COLS = "id, student_code, profile_id, name, name_bn, father_name, mother_name, date_of_birth, gender, birth_reg_no, photo_path, address, is_active, created_at";
const EXT_COLS = `${CORE_COLS}, blood_group, religion, nationality, permanent_address, father_phone, father_occupation, mother_phone, mother_occupation, previous_school, previous_class, admission_date, admission_remarks`;

/** Fetches student core + optional admission detail columns, seamlessly tolerating un-migrated 0005 columns. */
export async function fetchStudentRecordResilient(db: Db, studentId: string): Promise<StudentFullRecord | null> {
  const res = await db.from("students").select(EXT_COLS).eq("id", studentId).maybeSingle();
  if (!res.error) return (res.data as unknown as StudentFullRecord | null) ?? null;
  if (!isMissingColumnError(res.error)) return null;

  const fallback = await db.from("students").select(CORE_COLS).eq("id", studentId).maybeSingle();
  if (fallback.error || !fallback.data) return null;
  const base = fallback.data as Record<string, unknown>;
  return {
    ...(base as unknown as StudentFullRecord),
    blood_group: null,
    religion: null,
    nationality: "বাংলাদেশি",
    permanent_address: null,
    father_phone: null,
    father_occupation: null,
    mother_phone: null,
    mother_occupation: null,
    previous_school: null,
    previous_class: null,
    admission_date: null,
    admission_remarks: null,
  };
}

export async function getStudentAdmissionDossier(db: Db, studentId: string): Promise<StudentAdmissionDossier | null> {
  const student = await fetchStudentRecordResilient(db, studentId);
  if (!student) return null;

  const [{ data: enrRows }, { data: sgRows }] = await Promise.all([
    db
      .from("enrollments")
      .select("id, roll, session_id, class_id, section_id, group_id, is_active, academic_sessions ( name, is_current ), classes ( name, name_bn ), sections ( name, name_bn ), groups ( name, name_bn )")
      .eq("student_id", studentId)
      .order("created_at", { ascending: false })
      .limit(5),
    db
      .from("student_guardians")
      .select("relation, guardians ( id, name, phone, whatsapp, email, profile_id )")
      .eq("student_id", studentId)
      .limit(1),
  ]);

  const rawEnrs = (enrRows ?? []) as unknown as {
    id: string;
    roll: number;
    session_id: string;
    class_id: string;
    section_id: string;
    group_id: string | null;
    is_active: boolean;
    academic_sessions: { name: string; is_current: boolean } | null;
    classes: { name: string; name_bn: string | null } | null;
    sections: { name: string; name_bn: string | null } | null;
    groups: { name: string; name_bn: string | null } | null;
  }[];
  const activeEnr = rawEnrs.find((e) => e.is_active && e.academic_sessions?.is_current) ?? rawEnrs.find((e) => e.is_active) ?? rawEnrs[0] ?? null;

  const enrollment = activeEnr
    ? {
        id: activeEnr.id,
        roll: activeEnr.roll,
        sessionId: activeEnr.session_id,
        sessionName: activeEnr.academic_sessions?.name ?? "",
        classId: activeEnr.class_id,
        className: activeEnr.classes?.name_bn || activeEnr.classes?.name || "",
        sectionId: activeEnr.section_id,
        sectionName: activeEnr.sections?.name_bn || activeEnr.sections?.name || "",
        groupId: activeEnr.group_id,
        groupName: activeEnr.groups ? activeEnr.groups.name_bn || activeEnr.groups.name : null,
      }
    : null;

  const sgFirst = (sgRows?.[0] as unknown as { relation: string | null; guardians: { id: string; name: string; phone: string | null; whatsapp: string | null; email: string | null; profile_id: string | null } | null } | undefined);
  let guardian: StudentAdmissionDossier["guardian"] = null;
  if (sgFirst?.guardians) {
    const g = sgFirst.guardians;
    const sibMap = await getGuardianChildMap(db, [g.id]);
    guardian = {
      id: g.id,
      name: g.name,
      phone: g.phone,
      whatsapp: g.whatsapp,
      email: g.email,
      relation: sgFirst.relation,
      hasLogin: !!g.profile_id,
      siblings: sibMap.get(g.id) ?? [],
    };
  }

  let applicationNo: string | null = null;
  let resolvedPhotoUrl = student.photo_path || null;
  try {
    const { data: app } = await db
      .from("admission_applications")
      .select("application_no, father_occupation, mother_occupation, previous_school, admission_documents ( kind, file_path )")
      .eq("student_id", studentId)
      .limit(1)
      .maybeSingle();
    if (app) {
      applicationNo = app.application_no as string;
      if (!student.father_occupation && app.father_occupation) student.father_occupation = app.father_occupation as string;
      if (!student.mother_occupation && app.mother_occupation) student.mother_occupation = app.mother_occupation as string;
      if (!student.previous_school && app.previous_school) student.previous_school = app.previous_school as string;
      const docs = (app.admission_documents ?? []) as { kind: string; file_path: string }[];
      const photoDoc = docs.find((d) => d.kind === "photo");
      if (!resolvedPhotoUrl && photoDoc?.file_path) {
        resolvedPhotoUrl = `/api/staff/admission-doc?path=${encodeURIComponent(photoDoc.file_path)}`;
      }
    }
  } catch {
    // 0003 admission tables optional
  }

  let subjects: StudentAdmissionDossier["subjects"] = [];
  let fees: StudentAdmissionDossier["fees"] = [];
  if (enrollment) {
    const { data: subData } = await db
      .from("subjects")
      .select("name, name_bn, code, group_id, is_optional, display_order, subject_components ( default_full_marks, is_active )")
      .eq("class_id", enrollment.classId)
      .eq("is_active", true)
      .order("display_order");
    subjects = ((subData ?? []) as unknown as {
      name: string;
      name_bn: string | null;
      code: string | null;
      group_id: string | null;
      is_optional: boolean;
      subject_components: { default_full_marks: number; is_active: boolean }[];
    }[])
      .filter((s) => !s.group_id || !enrollment.groupId || s.group_id === enrollment.groupId)
      .map((s) => ({
        name: s.name_bn || s.name,
        code: s.code,
        fullMarks: (s.subject_components ?? []).filter((c) => c.is_active).reduce((sum, c) => sum + Number(c.default_full_marks || 0), 0),
        isOptional: s.is_optional,
      }));

    try {
      const { data: feeData } = await db
        .from("fee_structures")
        .select("kind, name, amount")
        .eq("class_id", enrollment.classId)
        .eq("session_id", enrollment.sessionId)
        .eq("is_active", true)
        .order("kind");
      fees = (feeData ?? []).map((f) => ({ kind: f.kind as string, name: f.name as string, amount: Number(f.amount || 0) }));
    } catch {
      // 0003 fee_structures optional
    }
  }

  return {
    student,
    enrollment,
    guardian,
    applicationNo,
    resolvedPhotoUrl,
    subjects,
    fees,
  };
}
