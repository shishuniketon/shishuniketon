"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/components/action-form";
import { admissionFormUrl } from "@/lib/auth/admission-slip";
import { ADMIN_ROLES, requireRole, STAFF_ROLES, SUPER_ADMIN_ROLES, type Session } from "@/lib/auth/session";
import {
  createAdminAccount,
  provisionOrResetGuardianLogin,
  provisionOrResetStudentLogin,
  removeTeacherAssignment,
  resetUserPassword,
  updateTeacher,
  updateUserAccess,
} from "@/lib/services/accounts";
import { confirmAdmissionApplication, createAdmissionCycle, toggleAdmissionCycle, updateApplicationStatus } from "@/lib/services/admissions";
import { addSubjectToExam } from "@/lib/services/exams";
import {
  addLedgerEntry,
  addWaiver,
  createFeeStructure,
  createSalarySheet,
  generateClassInvoices,
  markSalaryPaid,
  recordFeePayment,
  toggleFeeStructure,
} from "@/lib/services/fees";
import { mergeDuplicateGuardians } from "@/lib/services/guardians";
import { saveGridMarks, saveMatrixMarks, type GridEntryInput, type MatrixEntryInput } from "@/lib/services/marks";
import { saveQuickResultSheet, type QuickSavePayload } from "@/lib/services/quick-results";
import { createRoutineSlot, deleteRoutineSlot, toggleRoutinePublish, type DayOfWeek, type RoutineKind } from "@/lib/services/routines";
import {
  createClass,
  createGroup,
  createSingleStudent,
  ensureDefaultSections,
  promoteStudents,
  reactivateSubject,
  seedDefaultSubjectsForClass,
  setCurrentSession,
  toggleGroupActive,
  toggleSessionActive,
  toggleStudentActive,
  updateClass,
  updateSection,
  updateStudentEnrollment,
  updateSubject,
} from "@/lib/services/setup";
import { ServiceError } from "@/lib/services/util";
import { supabaseAdmin } from "@/lib/supabase/admin";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => Number(text(f, k).replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))));

async function guarded(roles: Parameters<typeof requireRole>[0], fn: (s: Session) => Promise<ActionState>): Promise<ActionState> {
  const s = await requireRole(roles);
  try {
    return await fn(s);
  } catch (e) {
    if (e instanceof ServiceError || e instanceof z.ZodError) {
      return { error: e instanceof z.ZodError ? "ফর্মের তথ্য সঠিকভাবে পূরণ করুন।" : e.message };
    }
    console.error(e);
    return { error: "কিছু একটা ভুল হয়েছে। আবার চেষ্টা করুন।" };
  }
}

// ---------------------------------------------------------------- classes, sessions, sections, groups
export async function addClassAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    await createClass(supabaseAdmin(), {
      name: z.string().min(1).max(60).parse(text(f, "name")),
      nameBn: text(f, "nameBn"),
      displayOrder: Number(text(f, "displayOrder") || 0),
      evalType: z.enum(["gpa", "marks", "comment"]).parse(text(f, "evalType")),
      createdBy: s.userId,
    });
    revalidatePath("/staff/setup/classes");
    revalidatePath("/academics");
    return { ok: "নতুন শ্রেণি যোগ হয়েছে।" };
  });
}

export async function updateClassAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    await updateClass(supabaseAdmin(), {
      id: z.uuid().parse(text(f, "id")),
      name: z.string().min(1).max(60).parse(text(f, "name")),
      nameBn: text(f, "nameBn"),
      displayOrder: Number(text(f, "displayOrder") || 0),
      evalType: z.enum(["gpa", "marks", "comment"]).parse(text(f, "evalType")),
      isActive: f.get("isActive") === "on",
      updatedBy: s.userId,
    });
    revalidatePath("/staff/setup/classes");
    revalidatePath("/academics");
    return { ok: "শ্রেণির তথ্য হালনাগাদ হয়েছে।" };
  });
}

export async function setCurrentSessionAction(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  await setCurrentSession(supabaseAdmin(), z.uuid().parse(text(f, "sessionId")), s.userId);
  revalidatePath("/staff/setup/classes");
  revalidatePath("/staff/exams");
  revalidatePath("/results");
}

export async function toggleSessionActiveAction(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  try {
    await toggleSessionActive(supabaseAdmin(), z.uuid().parse(text(f, "sessionId")), text(f, "active") === "true", s.userId);
  } catch (e) {
    const { redirect } = await import("next/navigation");
    redirect(`/staff/setup/classes?error=${encodeURIComponent(e instanceof ServiceError ? e.message : "Failed")}`);
  }
  revalidatePath("/staff/setup/classes");
}

export async function addGroupAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    await createGroup(supabaseAdmin(), { name: z.string().min(1).max(60).parse(text(f, "name")), nameBn: text(f, "nameBn"), createdBy: s.userId });
    revalidatePath("/staff/setup/classes");
    return { ok: "নতুন বিভাগ যোগ হয়েছে।" };
  });
}

export async function toggleGroupAction(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  await toggleGroupActive(supabaseAdmin(), z.uuid().parse(text(f, "groupId")), text(f, "active") === "true", s.userId);
  revalidatePath("/staff/setup/classes");
}

export async function ensureSectionsAction() {
  return guarded(ADMIN_ROLES, async (s) => {
    const n = await ensureDefaultSections(supabaseAdmin(), s.userId);
    revalidatePath("/staff/setup/sections");
    return { ok: n > 0 ? `${n}টি শ্রেণিতে 'ক (A)' শাখা স্বয়ংক্রিয়ভাবে তৈরি হয়েছে।` : "সব শ্রেণিতে আগেই শাখা তৈরি আছে।" };
  });
}

export async function updateSectionAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    await updateSection(supabaseAdmin(), {
      id: z.uuid().parse(text(f, "id")),
      name: z.string().min(1).max(20).parse(text(f, "name")),
      nameBn: text(f, "nameBn"),
      isActive: f.get("isActive") === "on",
      updatedBy: s.userId,
    });
    revalidatePath("/staff/setup/sections");
    return { ok: "শাখা হালনাগাদ হয়েছে।" };
  });
}

// ---------------------------------------------------------------- subjects
export async function seedSubjectsAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const n = await seedDefaultSubjectsForClass(supabaseAdmin(), z.uuid().parse(text(f, "classId")), s.userId);
    revalidatePath("/staff/setup/subjects");
    return { ok: n > 0 ? `${n}টি প্রস্তাবিত বিষয় স্বয়ংক্রিয়ভাবে যোগ হয়েছে!` : "এই শ্রেণিতে প্রস্তাবিত বিষয়গুলো আগে থেকেই আছে।" };
  });
}

export async function reactivateSubjectAction(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  await reactivateSubject(supabaseAdmin(), z.uuid().parse(text(f, "subjectId")), s.userId);
  revalidatePath("/staff/setup/subjects");
}

export async function updateSubjectAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const kinds = ["mcq", "cq", "practical", "viva", "total"] as const;
    const components = kinds.filter((k) => text(f, `c_${k}`) !== "").map((k) => ({ kind: k, full: num(f, `c_${k}`) }));
    await updateSubject(supabaseAdmin(), {
      id: z.uuid().parse(text(f, "subjectId")),
      name: z.string().min(1).max(80).parse(text(f, "name")),
      nameBn: text(f, "nameBn"),
      code: text(f, "code"),
      isOptional: f.get("isOptional") === "on",
      order: Number(text(f, "order") || 0),
      components,
      updatedBy: s.userId,
    });
    revalidatePath("/staff/setup/subjects");
    return { ok: "বিষয় হালনাগাদ হয়েছে।" };
  });
}

export async function addSubjectToExamAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async () => {
    await addSubjectToExam(supabaseAdmin(), z.uuid().parse(text(f, "examId")), z.uuid().parse(text(f, "subjectId")));
    revalidatePath("/staff/setup/subjects");
    revalidatePath("/staff/exams");
    return { ok: "চলমান পরীক্ষায় বিষয়টি যুক্ত হয়েছে (টেমপ্লেট সংস্করণ হালনাগাদ হয়েছে)।" };
  });
}

// ---------------------------------------------------------------- students & promotion
export async function addSingleStudentAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const existingGuardianId = text(f, "existingGuardianId") || null;
    const linkToExisting = f.get("linkToExisting") !== "false";
    const createStudentLogin = f.get("createStudentLogin") !== "off";
    const createGuardianLogin = f.get("createGuardianLogin") !== "off";
    const resetExistingGuardianPassword = f.get("resetExistingGuardianPassword") === "on";
    const samePermanent = f.get("samePermanent") === "on";
    const presentAddr = text(f, "address");
    const permanentAddr = samePermanent ? presentAddr : text(f, "permanentAddress");

    const r = await createSingleStudent(supabaseAdmin(), {
      sessionId: z.uuid().parse(text(f, "sessionId")),
      sectionId: z.uuid().parse(text(f, "sectionId")),
      groupId: text(f, "groupId") || null,
      roll: z.coerce.number().int().min(1).parse(num(f, "roll")),
      name: z.string().min(1).max(120).parse(text(f, "name")),
      nameBn: text(f, "nameBn"),
      father: text(f, "father"),
      fatherPhone: text(f, "fatherPhone"),
      fatherOccupation: text(f, "fatherOccupation"),
      mother: text(f, "mother"),
      motherPhone: text(f, "motherPhone"),
      motherOccupation: text(f, "motherOccupation"),
      gender: text(f, "gender"),
      dateOfBirth: text(f, "dob"),
      birthRegNo: text(f, "birthRegNo"),
      bloodGroup: text(f, "bloodGroup"),
      religion: text(f, "religion"),
      nationality: text(f, "nationality") || "বাংলাদেশি",
      photoPath: text(f, "photoPath"),
      address: presentAddr,
      permanentAddress: permanentAddr,
      previousSchool: text(f, "previousSchool"),
      previousClass: text(f, "previousClass"),
      admissionDate: text(f, "admissionDate"),
      admissionRemarks: text(f, "admissionRemarks"),
      guardianName: text(f, "guardianName"),
      guardianRelation: text(f, "guardianRelation") || "guardian",
      phone: text(f, "phone"),
      whatsapp: text(f, "whatsapp"),
      email: text(f, "email"),
      existingGuardianId,
      linkToExisting,
      createStudentLogin,
      createGuardianLogin,
      resetExistingGuardianPassword,
      createdBy: s.userId,
    });
    revalidatePath("/staff/setup/students");
    revalidatePath("/portal");

    const admissionUrl = admissionFormUrl(r.studentId, {
      sl: r.studentLogin?.loginId ?? r.studentCode,
      sp: r.studentLogin?.password,
      gl: r.guardianLogin?.loginId,
      gp: r.guardianLogin?.password,
      ga: r.guardianLogin?.alreadyActive,
    });

    return {
      ok: `শিক্ষার্থী ভর্তি সম্পন্ন হয়েছে (আইডি: ${r.studentCode}, রোল: ${r.roll})।`,
      admission: {
        studentId: r.studentId,
        studentCode: r.studentCode,
        studentName: r.studentName,
        className: r.className,
        sectionName: r.sectionName,
        sessionName: r.sessionName,
        roll: r.roll,
        admissionUrl,
        studentLogin: r.studentLogin,
        guardianLogin: r.guardianLogin,
      },
    };
  });
}

export async function updateStudentAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const opt = (key: string) => (f.has(key) ? text(f, key) : undefined);
    await updateStudentEnrollment(supabaseAdmin(), {
      enrollmentId: z.uuid().parse(text(f, "enrollmentId")),
      studentId: z.uuid().parse(text(f, "studentId")),
      sectionId: z.uuid().parse(text(f, "sectionId")),
      groupId: text(f, "groupId") || null,
      roll: z.coerce.number().int().min(1).parse(num(f, "roll")),
      name: z.string().min(1).max(120).parse(text(f, "name")),
      nameBn: text(f, "nameBn"),
      father: text(f, "father"),
      fatherPhone: opt("fatherPhone"),
      fatherOccupation: opt("fatherOccupation"),
      mother: text(f, "mother"),
      motherPhone: opt("motherPhone"),
      motherOccupation: opt("motherOccupation"),
      dateOfBirth: opt("dob"),
      gender: opt("gender"),
      bloodGroup: opt("bloodGroup"),
      religion: opt("religion"),
      nationality: opt("nationality"),
      birthRegNo: opt("birthRegNo"),
      photoPath: opt("photoPath"),
      address: opt("address"),
      permanentAddress: opt("permanentAddress"),
      previousSchool: opt("previousSchool"),
      previousClass: opt("previousClass"),
      admissionRemarks: opt("admissionRemarks"),
      phone: text(f, "phone"),
      whatsapp: text(f, "whatsapp"),
      email: text(f, "email"),
      existingGuardianId: text(f, "existingGuardianId") || null,
      updatedBy: s.userId,
    });
    revalidatePath("/staff/setup/students");
    revalidatePath("/portal");
    return { ok: "শিক্ষার্থীর তথ্য হালনাগাদ হয়েছে।" };
  });
}

export async function issueSlipCredentialsAction(args: {
  studentId: string;
  guardianId?: string | null;
  mode: "both" | "student" | "guardian";
}): Promise<{
  error?: string;
  creds?: { sl?: string; sp?: string; gl?: string; gp?: string; ga?: boolean };
}> {
  const s = await requireRole(ADMIN_ROLES);
  try {
    const db = supabaseAdmin();
    const out: { sl?: string; sp?: string; gl?: string; gp?: string; ga?: boolean } = {};
    if (args.mode === "both" || args.mode === "student") {
      const sr = await provisionOrResetStudentLogin(db, z.uuid().parse(args.studentId), s.userId);
      out.sl = sr.loginId;
      out.sp = sr.password;
    }
    if ((args.mode === "both" || args.mode === "guardian") && args.guardianId) {
      const gr = await provisionOrResetGuardianLogin(db, z.uuid().parse(args.guardianId), s.userId);
      out.gl = gr.loginId;
      out.gp = gr.password;
      out.ga = false;
    }
    revalidatePath("/staff/setup/students");
    revalidatePath(`/staff/setup/students/${args.studentId}/admission-form`);
    return { creds: out };
  } catch (e) {
    return { error: e instanceof ServiceError ? e.message : "লগইন পাসওয়ার্ড তৈরি করা যায়নি।" };
  }
}

export async function mergeDuplicateGuardiansAction() {
  return guarded(ADMIN_ROLES, async (s) => {
    const r = await mergeDuplicateGuardians(supabaseAdmin(), s.userId);
    revalidatePath("/staff/setup/students");
    revalidatePath("/portal");
    if (r.mergedGroups === 0) return { ok: "কোনো ডুপ্লিকেট অভিভাবক পাওয়া যায়নি — সব ভাই-বোন সঠিকভাবে লিংক করা আছে।" };
    return { ok: `${r.mergedGroups}টি পরিবারের ডুপ্লিকেট অভিভাবক একত্র করা হয়েছে (${r.movedLinks}টি সন্তান লিংক যুক্ত হয়েছে)। এখন অভিভাবক একটি লগইন থেকেই সব সন্তান দেখতে পারবেন।` };
  });
}

export async function toggleStudentActiveAction(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  await toggleStudentActive(supabaseAdmin(), z.uuid().parse(text(f, "studentId")), text(f, "active") === "true", s.userId);
  revalidatePath("/staff/setup/students");
}

export async function guardianLoginResetAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const r = await provisionOrResetGuardianLogin(supabaseAdmin(), z.uuid().parse(text(f, "guardianId")), s.userId);
    revalidatePath("/staff/setup/students");
    revalidatePath("/portal");
    return {
      ok: `${r.mergedWithExisting ? "ডুপ্লিকেট অভিভাবক একত্র করে পাসওয়ার্ড রিসেট হয়েছে" : r.wasReset ? "অভিভাবকের পাসওয়ার্ড রিসেট হয়েছে" : "অভিভাবক লগইন তৈরি হয়েছে"}।\nলগইন আইডি: ${r.loginId}\nঅস্থায়ী পাসওয়ার্ড (একবারই দেখানো হবে): ${r.password}`,
    };
  });
}

export async function studentLoginResetAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const r = await provisionOrResetStudentLogin(supabaseAdmin(), z.uuid().parse(text(f, "studentId")), s.userId);
    revalidatePath("/staff/setup/students");
    return {
      ok: `${r.wasReset ? "শিক্ষার্থীর পাসওয়ার্ড রিসেট হয়েছে" : "শিক্ষার্থী লগইন তৈরি হয়েছে"}।\nলগইন আইডি: ${r.loginId}\nঅস্থায়ী পাসওয়ার্ড (একবারই দেখানো হবে): ${r.password}`,
    };
  });
}

export async function promoteStudentsAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const selected = f.getAll("promote").map(String);
    const items = selected.map((studentId) => ({
      studentId: z.uuid().parse(studentId),
      newRoll: z.coerce.number().int().min(1).parse(num(f, `roll_${studentId}`)),
    }));
    const r = await promoteStudents(supabaseAdmin(), {
      targetSessionId: z.uuid().parse(text(f, "targetSessionId")),
      targetSectionId: z.uuid().parse(text(f, "targetSectionId")),
      targetGroupId: text(f, "targetGroupId") || null,
      items,
      createdBy: s.userId,
    });
    revalidatePath("/staff/setup/promotion");
    revalidatePath("/staff/setup/students");
    return { ok: `${r.promoted} জন শিক্ষার্থী নতুন শ্রেণিতে উত্তীর্ণ হয়েছে!${r.skipped > 0 ? ` (${r.skipped} জন আগে থেকেই ভর্তি ছিল)` : ""}` };
  });
}

// ---------------------------------------------------------------- teachers
export async function updateTeacherAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    await updateTeacher(supabaseAdmin(), {
      teacherId: z.uuid().parse(text(f, "teacherId")),
      fullName: z.string().min(2).max(100).parse(text(f, "fullName")),
      phone: text(f, "phone"),
      designation: text(f, "designation"),
      qualification: text(f, "qualification"),
      isActive: f.get("isActive") === "on",
      updatedBy: s.userId,
    });
    revalidatePath("/staff/setup/teachers");
    return { ok: "শিক্ষকের তথ্য হালনাগাদ হয়েছে।" };
  });
}

export async function resetTeacherPasswordAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const r = await resetUserPassword(supabaseAdmin(), z.uuid().parse(text(f, "profileId")), s.userId);
    return { ok: `নতুন অস্থায়ী পাসওয়ার্ড (একবারই দেখানো হবে): ${r.password}` };
  });
}

export async function removeAssignmentAction(f: FormData) {
  await requireRole(ADMIN_ROLES);
  await removeTeacherAssignment(supabaseAdmin(), z.uuid().parse(text(f, "assignmentId")));
  revalidatePath("/staff/setup/teachers");
}

// ---------------------------------------------------------------- routines (SUPER ADMIN ONLY)
export async function addRoutineSlotAction(_p: ActionState, f: FormData) {
  return guarded(SUPER_ADMIN_ROLES, async (s) => {
    const kind = z.enum(["class", "exam"]).parse(text(f, "kind")) as RoutineKind;
    await createRoutineSlot(supabaseAdmin(), {
      sessionId: z.uuid().parse(text(f, "sessionId")),
      kind,
      classId: z.uuid().parse(text(f, "classId")),
      sectionId: text(f, "sectionId") || null,
      examId: text(f, "examId") || null,
      dayOfWeek: (text(f, "dayOfWeek") || null) as DayOfWeek | null,
      examDate: text(f, "examDate") || null,
      periodNo: z.coerce.number().int().min(1).max(20).parse(num(f, "periodNo") || 1),
      startTime: z.string().min(1).max(20).parse(text(f, "startTime")),
      endTime: z.string().min(1).max(20).parse(text(f, "endTime")),
      subjectId: text(f, "subjectId") || null,
      subjectName: text(f, "subjectName") || null,
      teacherId: text(f, "teacherId") || null,
      room: text(f, "room") || null,
      isPublished: f.get("isPublished") === "on",
      createdBy: s.userId,
    });
    revalidatePath("/staff/routines");
    revalidatePath("/academics");
    revalidatePath("/portal");
    return { ok: "রুটিনে নতুন স্লট যোগ হয়েছে।" };
  });
}

export async function toggleRoutinePublishAction(f: FormData) {
  const s = await requireRole(SUPER_ADMIN_ROLES);
  await toggleRoutinePublish(supabaseAdmin(), z.uuid().parse(text(f, "id")), text(f, "publish") === "true", s.userId);
  revalidatePath("/staff/routines");
  revalidatePath("/academics");
}

export async function deleteRoutineSlotAction(f: FormData) {
  await requireRole(SUPER_ADMIN_ROLES);
  await deleteRoutineSlot(supabaseAdmin(), z.uuid().parse(text(f, "id")));
  revalidatePath("/staff/routines");
  revalidatePath("/academics");
}

// ---------------------------------------------------------------- admissions
export async function createAdmissionCycleAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const db = supabaseAdmin();
    const { data: classes } = await db.from("classes").select("id").eq("is_active", true);
    const seats = (classes ?? [])
      .map((c) => ({ classId: c.id as string, seats: Number(text(f, `seat_${c.id}`) || 0) }))
      .filter((x) => x.seats > 0);
    await createAdmissionCycle(db, {
      sessionId: z.uuid().parse(text(f, "sessionId")),
      name: z.string().min(2).max(120).parse(text(f, "name")),
      opensOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(text(f, "opensOn")),
      closesOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(text(f, "closesOn")),
      fee: Number(text(f, "fee") || 0),
      rules: text(f, "rules"),
      seats,
      createdBy: s.userId,
    });
    revalidatePath("/staff/admissions");
    revalidatePath("/admissions");
    return { ok: "ভর্তি সেশন চালু হয়েছে।" };
  });
}

export async function toggleAdmissionCycleAction(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  await toggleAdmissionCycle(supabaseAdmin(), z.uuid().parse(text(f, "cycleId")), text(f, "active") === "true", s.userId);
  revalidatePath("/staff/admissions");
  revalidatePath("/admissions");
}

export async function updateApplicationStatusAction(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  await updateApplicationStatus(supabaseAdmin(), {
    applicationId: z.uuid().parse(text(f, "applicationId")),
    status: z.enum(["submitted", "under_review", "test", "selected", "waitlisted", "rejected"]).parse(text(f, "status")),
    updatedBy: s.userId,
  });
  revalidatePath("/staff/admissions");
}

export async function confirmAdmissionAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const r = await confirmAdmissionApplication(supabaseAdmin(), {
      applicationId: z.uuid().parse(text(f, "applicationId")),
      sectionId: z.uuid().parse(text(f, "sectionId")),
      createGuardianAccount: f.get("createLogin") !== "off",
      actorId: s.userId,
    });
    revalidatePath("/staff/admissions");
    revalidatePath("/staff/setup/students");
    revalidatePath("/portal");
    const admissionUrl = admissionFormUrl(r.studentId, {
      sl: r.studentLogin?.loginId ?? r.studentCode,
      sp: r.studentLogin?.password,
      gl: r.guardianLogin?.loginId,
      gp: r.guardianLogin?.password,
      ga: r.guardianLogin?.alreadyActive,
    });
    return {
      ok: `ভর্তি চূড়ান্ত হয়েছে! রোল: ${r.roll}, শিক্ষার্থী আইডি: ${r.studentCode}`,
      admission: {
        studentId: r.studentId,
        studentCode: r.studentCode,
        studentName: r.studentName,
        className: r.className,
        sectionName: r.sectionName,
        sessionName: r.sessionName,
        roll: r.roll,
        admissionUrl,
        studentLogin: r.studentLogin,
        guardianLogin: r.guardianLogin,
      },
    };
  });
}

// ---------------------------------------------------------------- fees & accounting
export async function createFeeStructureAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    await createFeeStructure(supabaseAdmin(), {
      classId: z.uuid().parse(text(f, "classId")),
      sessionId: z.uuid().parse(text(f, "sessionId")),
      kind: z.enum(["admission", "monthly", "exam", "session", "misc"]).parse(text(f, "kind")),
      name: z.string().min(2).max(100).parse(text(f, "name")),
      amount: z.coerce.number().min(0).parse(num(f, "amount")),
      createdBy: s.userId,
    });
    revalidatePath("/staff/fees");
    return { ok: "ফি কাঠামো সংরক্ষিত হয়েছে।" };
  });
}

export async function toggleFeeStructureAction(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  await toggleFeeStructure(supabaseAdmin(), z.uuid().parse(text(f, "id")), text(f, "active") === "true", s.userId);
  revalidatePath("/staff/fees");
}

export async function addWaiverAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    await addWaiver(supabaseAdmin(), {
      studentId: z.uuid().parse(text(f, "studentId")),
      sessionId: z.uuid().parse(text(f, "sessionId")),
      kind: z.enum(["percent", "amount"]).parse(text(f, "kind")),
      value: z.coerce.number().min(0).parse(num(f, "value")),
      reason: text(f, "reason"),
      createdBy: s.userId,
    });
    revalidatePath("/staff/fees");
    return { ok: "ছাড় (Waiver) সংরক্ষিত হয়েছে।" };
  });
}

export async function generateInvoicesAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const r = await generateClassInvoices(supabaseAdmin(), {
      feeStructureId: z.uuid().parse(text(f, "feeStructureId")),
      period: text(f, "period"),
      dueOn: text(f, "dueOn") || undefined,
      createdBy: s.userId,
    });
    revalidatePath("/staff/fees");
    return { ok: `${r.created}টি নতুন বিল তৈরি হয়েছে (মোট শিক্ষার্থী ${r.totalStudents} জন)।` };
  });
}

export async function collectFeeAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const r = await recordFeePayment(supabaseAdmin(), {
      invoiceId: z.uuid().parse(text(f, "invoiceId")),
      amount: z.coerce.number().positive().parse(num(f, "amount")),
      method: z.enum(["cash", "bkash", "nagad", "bank"]).parse(text(f, "method") || "cash"),
      paidOn: text(f, "paidOn") || undefined,
      receivedBy: s.userId,
    });
    revalidatePath("/staff/fees");
    revalidatePath("/portal");
    return { ok: `টাকা জমা হয়েছে! রসিদ নম্বর: ${r.receiptNo}` };
  });
}

export async function addLedgerEntryAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    await addLedgerEntry(supabaseAdmin(), {
      onDate: text(f, "onDate") || new Date().toISOString().slice(0, 10),
      kind: z.enum(["income", "expense"]).parse(text(f, "kind")),
      category: z.string().min(1).max(80).parse(text(f, "category")),
      description: text(f, "description"),
      amount: z.coerce.number().positive().parse(num(f, "amount")),
      createdBy: s.userId,
    });
    revalidatePath("/staff/fees");
    return { ok: "হিসাব খাতায় লিপিবদ্ধ হয়েছে।" };
  });
}

export async function createSalaryAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    await createSalarySheet(supabaseAdmin(), {
      month: z.string().regex(/^\d{4}-\d{2}$/).parse(text(f, "month")),
      teacherId: text(f, "teacherId") || null,
      staffName: z.string().min(2).max(100).parse(text(f, "staffName")),
      designation: text(f, "designation"),
      basic: Number(num(f, "basic") || 0),
      bonus: Number(num(f, "bonus") || 0),
      deduction: Number(num(f, "deduction") || 0),
      note: text(f, "note"),
      createdBy: s.userId,
    });
    revalidatePath("/staff/fees");
    return { ok: "বেতন শিট তৈরি হয়েছে।" };
  });
}

export async function paySalaryAction(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  await markSalaryPaid(supabaseAdmin(), {
    salaryId: z.uuid().parse(text(f, "salaryId")),
    method: z.enum(["cash", "bkash", "nagad", "bank"]).parse(text(f, "method") || "cash"),
    paidOn: text(f, "paidOn") || new Date().toISOString().slice(0, 10),
    actorId: s.userId,
  });
  revalidatePath("/staff/fees");
}

// ---------------------------------------------------------------- staff attendance & holidays
export async function saveStaffAttendanceAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const db = supabaseAdmin();
    const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(text(f, "date"));
    const { data: teachers } = await db.from("teachers").select("id").eq("is_active", true);
    const absent = new Set(f.getAll("absent").map(String));
    const late = new Set(f.getAll("late").map(String));
    const leave = new Set(f.getAll("leave").map(String));
    const rows = (teachers ?? []).map((t) => ({
      teacher_id: t.id,
      on_date: date,
      status: absent.has(t.id) ? "absent" : leave.has(t.id) ? "leave" : late.has(t.id) ? "late" : "present",
      created_by: s.userId,
      updated_by: s.userId,
    }));
    if (rows.length) {
      const { error } = await db.from("staff_attendance").upsert(rows, { onConflict: "teacher_id,on_date" });
      if (error) throw new ServiceError(error.message);
    }
    revalidatePath("/staff/attendance");
    return { ok: "শিক্ষক-কর্মচারীর উপস্থিতি সংরক্ষিত হয়েছে।" };
  });
}

export async function addHolidayAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const { error } = await supabaseAdmin()
      .from("holidays")
      .upsert(
        { on_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(text(f, "onDate")), title: z.string().min(2).max(120).parse(text(f, "title")), created_by: s.userId },
        { onConflict: "on_date" },
      );
    if (error) throw new ServiceError(error.message);
    revalidatePath("/staff/attendance");
    revalidatePath("/academics");
    return { ok: "ছুটির দিন যোগ হয়েছে।" };
  });
}

export async function deleteHolidayAction(f: FormData) {
  await requireRole(ADMIN_ROLES);
  await supabaseAdmin().from("holidays").delete().eq("id", z.uuid().parse(text(f, "id")));
  revalidatePath("/staff/attendance");
  revalidatePath("/academics");
}

// ---------------------------------------------------------------- communication & CMS extras
export async function saveTemplateAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const { error } = await supabaseAdmin()
      .from("message_templates")
      .update({ body: z.string().min(2).max(1500).parse(text(f, "body")), updated_by: s.userId })
      .eq("id", z.uuid().parse(text(f, "id")));
    if (error) throw new ServiceError(error.message);
    revalidatePath("/staff/communication");
    return { ok: "বার্তার টেমপ্লেট সংরক্ষিত হয়েছে।" };
  });
}

export async function retryEmailAction(f: FormData) {
  await requireRole(ADMIN_ROLES);
  await supabaseAdmin().from("email_queue").update({ status: "pending", attempts: 0, send_after: new Date().toISOString() }).eq("id", z.uuid().parse(text(f, "id")));
  revalidatePath("/staff/communication");
}

export async function saveEventAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const publish = f.get("publish") === "on";
    const { error } = await supabaseAdmin().from("events").insert({
      title: z.string().min(2).max(150).parse(text(f, "title")),
      description: text(f, "description") || null,
      starts_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(text(f, "startsOn")),
      ends_on: text(f, "endsOn") || null,
      status: publish ? "published" : "draft",
      created_by: s.userId,
    });
    if (error) throw new ServiceError(error.message);
    revalidatePath("/staff/cms/notices");
    revalidatePath("/");
    return { ok: "অনুষ্ঠান (Event) যোগ হয়েছে।" };
  });
}

export async function eventOpAction(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  const db = supabaseAdmin();
  const id = z.uuid().parse(text(f, "id"));
  const op = text(f, "op");
  if (op === "publish") await db.from("events").update({ status: "published", updated_by: s.userId }).eq("id", id);
  if (op === "unpublish") await db.from("events").update({ status: "draft", updated_by: s.userId }).eq("id", id);
  if (op === "delete") await db.from("events").delete().eq("id", id);
  revalidatePath("/staff/cms/notices");
  revalidatePath("/");
}

export async function saveGalleryItemAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const filePath = text(f, "filePath");
    if (!filePath) return { error: "দয়া করে একটি ছবি আপলোড করুন অথবা ছবির লিংক দিন।" };
    const { error } = await supabaseAdmin().from("gallery_items").insert({
      album: text(f, "album") || "ক্যাম্পাস",
      caption: text(f, "caption") || null,
      file_path: filePath,
      position: Number(text(f, "position") || 0),
      status: f.get("publish") === "on" ? "published" : "draft",
      created_by: s.userId,
    });
    if (error) throw new ServiceError(error.message);
    revalidatePath("/staff/cms/gallery");
    revalidatePath("/");
    return { ok: "ছবি গ্যালারিতে যোগ হয়েছে।" };
  });
}

export async function galleryOpAction(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  const db = supabaseAdmin();
  const id = z.uuid().parse(text(f, "id"));
  const op = text(f, "op");
  if (op === "publish") await db.from("gallery_items").update({ status: "published", updated_by: s.userId }).eq("id", id);
  if (op === "unpublish") await db.from("gallery_items").update({ status: "draft", updated_by: s.userId }).eq("id", id);
  if (op === "delete") await db.from("gallery_items").delete().eq("id", id);
  revalidatePath("/staff/cms/gallery");
  revalidatePath("/");
}

export async function saveFooterItemAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const { error } = await supabaseAdmin().from("footer_items").insert({
      grp: text(f, "grp") || "links",
      label: z.string().min(1).max(80).parse(text(f, "label")),
      url: z.string().min(1).max(300).parse(text(f, "url")),
      position: Number(text(f, "position") || 0),
      status: "published",
      created_by: s.userId,
    });
    if (error) throw new ServiceError(error.message);
    revalidatePath("/staff/cms/gallery");
    revalidatePath("/");
    return { ok: "ফুটার লিংক যোগ হয়েছে।" };
  });
}

export async function deleteFooterItemAction(f: FormData) {
  await requireRole(ADMIN_ROLES);
  await supabaseAdmin().from("footer_items").delete().eq("id", z.uuid().parse(text(f, "id")));
  revalidatePath("/staff/cms/gallery");
  revalidatePath("/");
}

export async function saveCommitteeAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const raw = text(f, "members");
    const members = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, role] = line.split("|").map((x) => x.trim());
        return { name, role: role || "" };
      })
      .filter((m) => m.name);
    const { error } = await supabaseAdmin()
      .from("site_settings")
      .upsert({ key: "committee", value: { members }, updated_at: new Date().toISOString(), updated_by: s.userId }, { onConflict: "key" });
    if (error) throw new ServiceError(error.message);
    revalidatePath("/about");
    revalidatePath("/staff/cms/pages");
    return { ok: "পরিচালনা কমিটির তালিকা সংরক্ষিত হয়েছে।" };
  });
}

// ---------------------------------------------------------------- super admin exclusive
export async function createAdminAction(_p: ActionState, f: FormData) {
  return guarded(SUPER_ADMIN_ROLES, async (s) => {
    const r = await createAdminAccount(supabaseAdmin(), {
      email: z.email().parse(text(f, "email")),
      fullName: z.string().min(2).max(100).parse(text(f, "fullName")),
      phone: text(f, "phone"),
      role: z.enum(["admin", "super_admin"]).parse(text(f, "role")),
      createdBy: s.userId,
    });
    revalidatePath("/staff/super/users");
    return { ok: `অ্যাকাউন্ট তৈরি হয়েছে!\nইমেইল: ${r.email}\nঅস্থায়ী পাসওয়ার্ড (একবারই দেখানো হবে): ${r.password}` };
  });
}

export async function resetAnyPasswordAction(_p: ActionState, f: FormData) {
  return guarded(SUPER_ADMIN_ROLES, async (s) => {
    const r = await resetUserPassword(supabaseAdmin(), z.uuid().parse(text(f, "userId")), s.userId);
    return { ok: `নতুন অস্থায়ী পাসওয়ার্ড (একবারই দেখানো হবে): ${r.password}` };
  });
}

export async function toggleUserActiveAction(f: FormData) {
  const s = await requireRole(SUPER_ADMIN_ROLES);
  const uid = z.uuid().parse(text(f, "userId"));
  if (uid === s.userId) return; // never lock yourself out
  await updateUserAccess(supabaseAdmin(), { userId: uid, isActive: text(f, "active") === "true", updatedBy: s.userId });
  revalidatePath("/staff/super/users");
}

export async function changeUserRoleAction(f: FormData) {
  const s = await requireRole(SUPER_ADMIN_ROLES);
  const uid = z.uuid().parse(text(f, "userId"));
  if (uid === s.userId) return;
  await updateUserAccess(supabaseAdmin(), {
    userId: uid,
    role: z.enum(["super_admin", "admin", "teacher"]).parse(text(f, "role")),
    updatedBy: s.userId,
  });
  revalidatePath("/staff/super/users");
}

export async function saveSystemConfigAction(_p: ActionState, f: FormData) {
  return guarded(SUPER_ADMIN_ROLES, async (s) => {
    const value = {
      schoolNameBn: z.string().min(2).max(120).parse(text(f, "schoolNameBn")),
      schoolNameEn: z.string().min(2).max(120).parse(text(f, "schoolNameEn")),
      eiin: z.string().min(1).max(20).parse(text(f, "eiin")),
      addressBn: z.string().min(2).max(200).parse(text(f, "addressBn")),
      addressEn: z.string().min(2).max(200).parse(text(f, "addressEn")),
      phones: text(f, "phones")
        .split(/[,|\n]/)
        .map((x) => x.trim())
        .filter(Boolean),
      email: z.email().parse(text(f, "email")),
      copyright: text(f, "copyright"),
      watermarkText: text(f, "watermarkText") || undefined,
      headSignatureUrl: text(f, "headSignatureUrl") || undefined,
      classTeacherSignatureUrl: text(f, "classTeacherSignatureUrl") || undefined,
      headSignatureLabel: text(f, "headSignatureLabel") || "প্রধান শিক্ষক",
      classTeacherSignatureLabel: text(f, "classTeacherSignatureLabel") || "শ্রেণি শিক্ষক",
      requireResultVerification: f.get("requireResultVerification") === "on",
      withholdResultOnFeeDue: f.get("withholdResultOnFeeDue") === "on",
      defaultPassPercent: Math.min(100, Math.max(0, Number(num(f, "defaultPassPercent") || 33))),
      defaultAllowDecimal: f.get("defaultAllowDecimal") === "on",
      defaultFourthSubject: f.get("defaultFourthSubject") === "on",
      tieBreakerOrder: text(f, "tieBreakerOrder") === "gpa_marks_roll" ? "gpa_marks_roll" : "marks_gpa_roll",
    };
    const { error } = await supabaseAdmin()
      .from("system_settings")
      .upsert({ key: "config", value, updated_at: new Date().toISOString(), updated_by: s.userId }, { onConflict: "key" });
    if (error) throw new ServiceError(error.message);
    revalidatePath("/");
    revalidatePath("/staff/super/settings");
    revalidatePath("/results");
    return { ok: "সিস্টেম ও মার্কশিট সেটিংস সংরক্ষিত হয়েছে!" };
  });
}

export async function createGradeScaleAction(_p: ActionState, f: FormData) {
  return guarded(SUPER_ADMIN_ROLES, async (s) => {
    const db = supabaseAdmin();
    const name = z.string().min(2).max(80).parse(text(f, "name"));
    const rows = text(f, "bands")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [min, grade, gp, fail] = l.split(",").map((x) => x.trim());
        return { min_percent: Number(min), grade, gp: Number(gp), is_fail: fail === "fail" || Number(gp) === 0 };
      });
    if (rows.length < 2 || rows.some((r) => Number.isNaN(r.min_percent) || !r.grade || Number.isNaN(r.gp))) {
      return { error: "প্রতিটি লাইনে minPercent,grade,gp লিখুন (যেমন: 80,A+,5.00)" };
    }
    const sc = await db.from("grade_scales").insert({ name, is_default: false, created_by: s.userId }).select("id").single();
    if (sc.error) throw new ServiceError(sc.error.message);
    const { error } = await db.from("grade_scale_items").insert(rows.map((r) => ({ ...r, scale_id: sc.data.id })));
    if (error) throw new ServiceError(error.message);
    revalidatePath("/staff/super/settings");
    revalidatePath("/staff/exams");
    return { ok: "নতুন গ্রেড স্কেল তৈরি হয়েছে।" };
  });
}

export async function setDefaultScaleAction(f: FormData) {
  const s = await requireRole(SUPER_ADMIN_ROLES);
  const db = supabaseAdmin();
  const id = z.uuid().parse(text(f, "scaleId"));
  await db.from("grade_scales").update({ is_default: false, updated_by: s.userId }).eq("is_default", true);
  await db.from("grade_scales").update({ is_default: true, updated_by: s.userId }).eq("id", id);
  revalidatePath("/staff/super/settings");
}

// ---------------------------------------------------------------- in-app marks grid & remarks
export async function saveGridAction(args: {
  examId: string;
  sectionId: string;
  subjectId: string;
  items: GridEntryInput[];
}): Promise<ActionState> {
  return guarded(STAFF_ROLES, async (s) => {
    const r = await saveGridMarks(supabaseAdmin(), { ...args, userId: s.userId, role: s.role });
    revalidatePath(`/staff/exams/${args.examId}/grid`);
    revalidatePath(`/staff/exams/${args.examId}/entry`);
    revalidatePath(`/staff/exams/${args.examId}`);
    revalidatePath(`/staff/exams/${args.examId}/tabulation`);
    revalidatePath(`/staff/exams/${args.examId}/marksheets`);
    revalidatePath("/results");
    revalidatePath("/portal");
    return {
      ok: r.recalculated
        ? `${r.saved}টি নম্বর সংরক্ষিত ও ফলাফল হালনাগাদ হয়েছে${r.examStatus === "published" ? " (ওয়েবসাইটেও আপডেট হয়েছে)" : ""}।`
        : `${r.saved}টি নম্বর সংরক্ষিত হয়েছে।`,
    };
  });
}

export async function saveMatrixAction(args: {
  examId: string;
  sectionId: string;
  items: MatrixEntryInput[];
  submitAll?: boolean;
}): Promise<ActionState> {
  return guarded(STAFF_ROLES, async (s) => {
    const r = await saveMatrixMarks(supabaseAdmin(), { ...args, userId: s.userId, role: s.role });
    revalidatePath(`/staff/exams/${args.examId}/grid`);
    revalidatePath(`/staff/exams/${args.examId}/entry`);
    revalidatePath(`/staff/exams/${args.examId}`);
    revalidatePath(`/staff/exams/${args.examId}/tabulation`);
    revalidatePath(`/staff/exams/${args.examId}/marksheets`);
    revalidatePath("/results");
    revalidatePath("/portal");
    if (args.submitAll) {
      return {
        ok: `${r.saved}টি নম্বর সংরক্ষিত হয়েছে (${r.submittedCount}টি বিষয় জমা হয়েছে${
          r.incompleteSubjects.length ? `; অসম্পূর্ণ থাকায় বাকি: ${r.incompleteSubjects.join(", ")}` : ""
        })।`,
      };
    }
    return {
      ok: r.recalculated
        ? `${r.subjectsCount}টি বিষয়ের ${r.saved}টি নম্বর সংরক্ষিত ও ফলাফল হালনাগাদ হয়েছে${r.examStatus === "published" ? " (ওয়েবসাইটেও আপডেট হয়েছে)" : ""}।`
        : `${r.subjectsCount}টি বিষয়ের মোট ${r.saved}টি নম্বর সংরক্ষিত হয়েছে।`,
    };
  });
}

export async function saveQuickResultAction(payload: Omit<QuickSavePayload, "userId">): Promise<{
  error?: string;
  result?: Awaited<ReturnType<typeof saveQuickResultSheet>>;
}> {
  const s = await requireRole(STAFF_ROLES);
  try {
    const result = await saveQuickResultSheet(supabaseAdmin(), { ...payload, userId: s.userId });
    revalidatePath("/staff/exams");
    revalidatePath("/staff/exams/quick");
    revalidatePath(`/staff/exams/${result.examId}`);
    revalidatePath("/staff/setup/classes");
    revalidatePath("/staff/setup/students");
    revalidatePath("/staff/setup/subjects");
    revalidatePath("/staff/setup/sections");
    revalidatePath("/results");
    revalidatePath("/portal");
    return { result };
  } catch (e) {
    if (e instanceof ServiceError || e instanceof z.ZodError) {
      return { error: e instanceof z.ZodError ? "ফর্মের তথ্য সঠিক নয়।" : e.message };
    }
    console.error(e);
    return { error: "ফলাফল সংরক্ষণ করা যায়নি। অনুগ্রহ করে তথ্য পরীক্ষা করে আবার চেষ্টা করুন।" };
  }
}

export async function saveRemarksAction(_p: ActionState, f: FormData) {
  return guarded(STAFF_ROLES, async (s) => {
    const db = supabaseAdmin();
    const examId = z.uuid().parse(text(f, "examId"));
    const enrollmentIds = f.getAll("enrollmentId").map(String);
    for (const eid of enrollmentIds) {
      const remarks = text(f, `remarks_${eid}`) || null;
      const commentLevel = text(f, `level_${eid}`) || null;
      await db
        .from("results")
        .upsert({ exam_id: examId, enrollment_id: eid, status: "pass", remarks, comment_level: commentLevel, updated_by: s.userId }, { onConflict: "exam_id,enrollment_id" });
    }
    revalidatePath(`/staff/exams/${examId}/grid`);
    return { ok: "মন্তব্য ও মূল্যায়ন সংরক্ষিত হয়েছে।" };
  });
}
