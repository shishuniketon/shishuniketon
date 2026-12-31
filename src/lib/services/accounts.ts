import { randomBytes } from "node:crypto";
import { loginEmail } from "@/lib/auth/login-email";
import { normalizeBdPhone } from "@/lib/messaging/whatsapp";
import { linkStudentGuardian, phoneVariants } from "./guardians";
import { must, ServiceError, type Db } from "./util";

export type Role = "super_admin" | "admin" | "teacher" | "student" | "guardian";

export const tempPassword = () => randomBytes(9).toString("base64url");

/** Creates an auth user and its profile. Rolls the auth user back if the profile fails. */
export async function createUserWithProfile(
  db: Db,
  a: { email: string; role: Role; fullName: string; phone?: string | null; createdBy?: string },
) {
  const password = tempPassword();
  const { data, error } = await db.auth.admin.createUser({ email: a.email, password, email_confirm: true });
  if (error) throw new ServiceError(error.message);
  const id = data.user.id;
  const { error: pe } = await db.from("profiles").insert({
    id,
    role: a.role,
    full_name: a.fullName,
    email: a.email.includes("@login.school.local") ? null : a.email,
    phone: a.phone ?? null,
    must_change_password: true,
    created_by: a.createdBy ?? null,
  });
  if (pe) {
    await db.auth.admin.deleteUser(id);
    throw new ServiceError(pe.message);
  }
  return { userId: id, password };
}

export async function createTeacher(
  db: Db,
  a: { email: string; fullName: string; phone?: string; designation?: string; qualification?: string; createdBy?: string },
) {
  const u = await createUserWithProfile(db, { ...a, role: "teacher" });
  try {
    const t = must(
      await db
        .from("teachers")
        .insert({ profile_id: u.userId, designation: a.designation ?? null, qualification: a.qualification ?? null, created_by: a.createdBy ?? null })
        .select("id")
        .single(),
    );
    return { teacherId: t.id as string, ...u };
  } catch (e) {
    await db.from("profiles").delete().eq("id", u.userId);
    await db.auth.admin.deleteUser(u.userId);
    throw e;
  }
}

export async function assignTeacher(
  db: Db,
  a: { teacherId: string; sessionId: string; classId: string; sectionId?: string | null; subjectId?: string | null; isClassTeacher?: boolean; createdBy?: string },
) {
  return must(
    await db
      .from("teacher_assignments")
      .insert({
        teacher_id: a.teacherId,
        session_id: a.sessionId,
        class_id: a.classId,
        section_id: a.sectionId ?? null,
        subject_id: a.subjectId ?? null,
        is_class_teacher: a.isClassTeacher ?? false,
        created_by: a.createdBy ?? null,
      })
      .select("id")
      .single(),
  );
}

/** Gives a guardian a login (mobile number as the ID). Reuses an existing guardian login with the same phone if duplicated. */
export async function provisionGuardianLogin(db: Db, guardianId: string, createdBy?: string) {
  const g = must(await db.from("guardians").select("id, name, phone, profile_id").eq("id", guardianId).single());
  if (g.profile_id) throw new ServiceError("This guardian already has a login");
  const phone = normalizeBdPhone(g.phone);
  if (!phone) throw new ServiceError("The guardian needs a valid mobile number to create a login");

  // If another guardian record for this same phone already has a login profile, merge this child link into that primary guardian.
  const variants = phoneVariants(g.phone);
  if (variants.length > 0) {
    const { data: samePhone } = await db
      .from("guardians")
      .select("id, profile_id")
      .in("phone", variants)
      .not("profile_id", "is", null)
      .neq("id", guardianId)
      .limit(1);
    const primary = samePhone?.[0];
    if (primary?.profile_id) {
      const { data: links } = await db.from("student_guardians").select("student_id, relation").eq("guardian_id", guardianId);
      for (const l of links ?? []) {
        await linkStudentGuardian(db, l.student_id as string, primary.id as string, (l.relation as string | null) ?? "guardian");
        await db.from("student_guardians").delete().eq("student_id", l.student_id).eq("guardian_id", guardianId);
      }
      await db.from("guardians").delete().eq("id", guardianId);
      const r = await resetUserPassword(db, primary.profile_id as string, createdBy);
      return { loginId: phone, password: r.password, mergedWithExisting: true };
    }
  }

  const u = await createUserWithProfile(db, { email: loginEmail(phone), role: "guardian", fullName: g.name, phone: g.phone, createdBy });
  const { error } = await db.from("guardians").update({ profile_id: u.userId }).eq("id", guardianId);
  if (error) throw new ServiceError(error.message);
  return { loginId: phone, password: u.password, mergedWithExisting: false };
}

/** Gives a student a login (student ID). */
export async function provisionStudentLogin(db: Db, studentId: string, createdBy?: string) {
  const s = must(await db.from("students").select("id, name, student_code, profile_id").eq("id", studentId).single());
  if (s.profile_id) throw new ServiceError("This student already has a login");
  const u = await createUserWithProfile(db, { email: loginEmail(s.student_code), role: "student", fullName: s.name, createdBy });
  const { error } = await db.from("students").update({ profile_id: u.userId }).eq("id", studentId);
  if (error) throw new ServiceError(error.message);
  return { loginId: s.student_code as string, password: u.password };
}

/** Super Admin only: creates an Admin or Super Admin account with a temporary password. */
export async function createAdminAccount(
  db: Db,
  a: { email: string; fullName: string; phone?: string; role: "admin" | "super_admin"; createdBy?: string },
) {
  const u = await createUserWithProfile(db, { email: a.email.trim().toLowerCase(), role: a.role, fullName: a.fullName.trim(), phone: a.phone?.trim() || null, createdBy: a.createdBy });
  return { userId: u.userId, email: a.email.trim().toLowerCase(), password: u.password };
}

/** Resets any user's password and forces password change on next login. Returns the temporary password once. */
export async function resetUserPassword(db: Db, userId: string, updatedBy?: string) {
  const password = tempPassword();
  const { error } = await db.auth.admin.updateUserById(userId, { password });
  if (error) throw new ServiceError(error.message);
  must(await db.from("profiles").update({ must_change_password: true, updated_by: updatedBy ?? null }).eq("id", userId).select("id").single());
  return { password };
}

export async function updateUserAccess(
  db: Db,
  a: { userId: string; role?: Role; isActive?: boolean; fullName?: string; phone?: string; updatedBy?: string },
) {
  const patch: Record<string, unknown> = { updated_by: a.updatedBy ?? null };
  if (a.role !== undefined) patch.role = a.role;
  if (a.isActive !== undefined) patch.is_active = a.isActive;
  if (a.fullName !== undefined) patch.full_name = a.fullName.trim();
  if (a.phone !== undefined) patch.phone = a.phone.trim() || null;
  must(await db.from("profiles").update(patch).eq("id", a.userId).select("id").single());
}

export async function removeTeacherAssignment(db: Db, assignmentId: string) {
  must(await db.from("teacher_assignments").delete().eq("id", assignmentId).select("id").single());
}

export async function updateTeacher(
  db: Db,
  a: { teacherId: string; fullName: string; phone?: string; designation?: string; qualification?: string; isActive: boolean; updatedBy?: string },
) {
  const t = must(
    await db
      .from("teachers")
      .update({
        designation: a.designation?.trim() || null,
        qualification: a.qualification?.trim() || null,
        is_active: a.isActive,
        updated_by: a.updatedBy ?? null,
      })
      .eq("id", a.teacherId)
      .select("profile_id")
      .single(),
  );
  if (t.profile_id) {
    await db
      .from("profiles")
      .update({ full_name: a.fullName.trim(), phone: a.phone?.trim() || null, is_active: a.isActive, updated_by: a.updatedBy ?? null })
      .eq("id", t.profile_id);
  }
}

export async function provisionOrResetGuardianLogin(db: Db, guardianId: string, actorId?: string) {
  const g = must(await db.from("guardians").select("id, name, phone, profile_id").eq("id", guardianId).single());
  if (g.profile_id) {
    const r = await resetUserPassword(db, g.profile_id, actorId);
    const phone = normalizeBdPhone(g.phone) ?? g.phone ?? "";
    return { loginId: phone, password: r.password, wasReset: true, mergedWithExisting: false };
  }
  const r = await provisionGuardianLogin(db, guardianId, actorId);
  return { loginId: r.loginId, password: r.password, wasReset: !!r.mergedWithExisting, mergedWithExisting: !!r.mergedWithExisting };
}

export async function provisionOrResetStudentLogin(db: Db, studentId: string, actorId?: string) {
  const s = must(await db.from("students").select("id, name, student_code, profile_id").eq("id", studentId).single());
  if (s.profile_id) {
    const r = await resetUserPassword(db, s.profile_id, actorId);
    return { loginId: s.student_code as string, password: r.password, wasReset: true };
  }
  const r = await provisionStudentLogin(db, studentId, actorId);
  return { ...r, wasReset: false };
}

