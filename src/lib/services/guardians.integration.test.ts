import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { provisionGuardianLogin } from "./accounts";
import { getStudentAdmissionDossier } from "./admission-dossier";
import { mergeDuplicateGuardians, searchExistingGuardians } from "./guardians";
import { createSection, createSingleStudent, importStudents } from "./setup";
import { must } from "./util";

const live = !!process.env.SUPABASE_SERVICE_ROLE_KEY && !!process.env.NEXT_PUBLIC_SUPABASE_URL;

describe.skipIf(!live)("multi-child guardian linking & portal visibility", () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const tag = `GUT${Date.now()}`;
  const phoneSuffix = String(Date.now()).slice(-8);
  const phoneLocal = `019${phoneSuffix}`;
  const phoneIntl = `+88019${phoneSuffix}`;
  const phoneBn = phoneLocal.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

  let sessionId = "";
  let clsId = "";
  let secId = "";
  const createdStudentIds: string[] = [];
  const createdGuardianIds: string[] = [];
  const extraAuthUserIds: string[] = [];
  let guardianUserId = "";

  beforeAll(async () => {
    sessionId = must(await db.from("academic_sessions").select("id").eq("is_current", true).single()).id as string;
    clsId = must(await db.from("classes").insert({ name: `${tag} Class`, display_order: 9998, eval_type: "gpa" }).select("id").single()).id as string;
    secId = await createSection(db, { classId: clsId, name: "A", nameBn: "ক" });
  });

  afterAll(async () => {
    if (guardianUserId) extraAuthUserIds.push(guardianUserId);
    if (createdStudentIds.length) {
      const { data: stRows } = await db.from("students").select("profile_id").in("id", createdStudentIds);
      for (const r of stRows ?? []) if (r.profile_id) extraAuthUserIds.push(r.profile_id as string);
      const { data: sgs } = await db.from("student_guardians").select("guardian_id").in("student_id", createdStudentIds);
      for (const r of sgs ?? []) createdGuardianIds.push(r.guardian_id as string);
      const uniqG = [...new Set(createdGuardianIds)];
      if (uniqG.length) {
        const { data: gRows } = await db.from("guardians").select("profile_id").in("id", uniqG);
        for (const r of gRows ?? []) if (r.profile_id) extraAuthUserIds.push(r.profile_id as string);
      }
      await db.from("student_guardians").delete().in("student_id", createdStudentIds);
      await db.from("enrollments").delete().in("student_id", createdStudentIds);
      await db.from("students").update({ profile_id: null }).in("id", createdStudentIds);
      await db.from("students").delete().in("id", createdStudentIds);
    }
    const uniqGuardians = [...new Set(createdGuardianIds)];
    if (uniqGuardians.length) {
      await db.from("guardians").update({ profile_id: null }).in("id", uniqGuardians);
      await db.from("guardians").delete().in("id", uniqGuardians);
    }
    for (const uid of [...new Set(extraAuthUserIds)]) {
      await db.from("profiles").delete().eq("id", uid);
      await db.auth.admin.deleteUser(uid);
    }
    if (secId) await db.from("sections").delete().eq("id", secId);
    if (clsId) await db.from("classes").delete().eq("id", clsId);
  });

  it("auto-links siblings across formats and shows all children via guardian RLS", async () => {
    const s1 = await createSingleStudent(db, {
      sessionId,
      sectionId: secId,
      roll: 1,
      name: `${tag} Child One`,
      guardianName: "মোঃ করিম মিয়া",
      father: "মোঃ করিম মিয়া",
      phone: phoneLocal,
    });
    createdStudentIds.push(s1.studentId);
    expect(s1.guardian?.linkedExisting).toBe(false);
    const gid = s1.guardian!.guardianId;
    createdGuardianIds.push(gid);

    const login = await provisionGuardianLogin(db, gid);
    const { data: gRow } = await db.from("guardians").select("profile_id").eq("id", gid).single();
    guardianUserId = gRow!.profile_id as string;

    // Adding sibling #2 with +880 format reuses the exact same guardian and login
    const s2 = await createSingleStudent(db, {
      sessionId,
      sectionId: secId,
      roll: 2,
      name: `${tag} Child Two`,
      guardianName: "মোঃ করিম মিয়া",
      father: "মোঃ করিম মিয়া",
      phone: phoneIntl,
    });
    createdStudentIds.push(s2.studentId);
    expect(s2.guardian?.linkedExisting).toBe(true);
    expect(s2.guardian?.guardianId).toBe(gid);
    expect(s2.guardian?.hasLogin).toBe(true);

    // Importing sibling #3 via Excel with Bangla digits also auto-links to G1
    const imp = await importStudents(db, {
      sessionId,
      classId: clsId,
      sectionId: secId,
      rows: [{ roll: 3, name: `${tag} Child Three`, guardianName: "মোঃ করিম মিয়া", phone: phoneBn }],
    });
    expect(imp.ok).toBe(true);
    expect(imp.linkedExisting).toBe(1);
    const { data: e3 } = await db.from("enrollments").select("student_id").eq("section_id", secId).eq("roll", 3).single();
    createdStudentIds.push(e3!.student_id as string);

    // Search helper returns 1 guardian with all 3 children & roll numbers
    const matches = await searchExistingGuardians(db, { phone: phoneLocal });
    expect(matches).toHaveLength(1);
    expect(matches[0].id).toBe(gid);
    expect(matches[0].hasLogin).toBe(true);
    expect(matches[0].children.map((c) => c.current?.roll).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([1, 2, 3]);

    // Update password cleanly via admin and sign in as the guardian to verify RLS sees ALL 3 children
    const pw = `SibTest-${Date.now()}`;
    await db.auth.admin.updateUserById(guardianUserId, { password: pw });
    const gClient = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const { error: signErr } = await gClient.auth.signInWithPassword({ email: `${login.loginId}@login.school.local`, password: pw });
    expect(signErr).toBeNull();

    const { data: visibleEnrollments } = await gClient.from("enrollments").select("roll, student_id").eq("is_active", true);
    expect((visibleEnrollments ?? []).map((x) => x.roll).sort((a, b) => a - b)).toEqual([1, 2, 3]);
  });

  it("merges legacy duplicate guardian rows sharing one phone number", async () => {
    const dupPhoneSuffix = String(Date.now() + 7).slice(-8);
    const dupPhone = `018${dupPhoneSuffix}`;
    const sA = await createSingleStudent(db, { sessionId, sectionId: secId, roll: 10, name: `${tag} Legacy A`, guardianName: "Legacy Parent", phone: dupPhone });
    const sB = await createSingleStudent(db, { sessionId, sectionId: secId, roll: 11, name: `${tag} Legacy B`, guardianName: "Legacy Parent", phone: dupPhone, linkToExisting: false });
    createdStudentIds.push(sA.studentId, sB.studentId);
    createdGuardianIds.push(sA.guardian!.guardianId, sB.guardian!.guardianId);
    expect(sA.guardian!.guardianId).not.toBe(sB.guardian!.guardianId);

    const res = await mergeDuplicateGuardians(db, undefined, [sA.guardian!.guardianId, sB.guardian!.guardianId]);
    expect(res.mergedGroups).toBeGreaterThanOrEqual(1);

    const matches = await searchExistingGuardians(db, { phone: dupPhone });
    expect(matches).toHaveLength(1);
    expect(matches[0].children.map((c) => c.current?.roll).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([10, 11]);
  });

  it("admits a student with full details, creates both student and guardian logins, and builds a complete admission dossier", async () => {
    const admPhone = `016${String(Date.now() + 99).slice(-8)}`;
    const res = await createSingleStudent(db, {
      sessionId,
      sectionId: secId,
      roll: 25,
      name: `${tag} Full Admission`,
      nameBn: "আদনান সামি",
      father: "মোঃ সেলিম উদ্দিন",
      fatherPhone: admPhone,
      fatherOccupation: "শিক্ষক",
      mother: "সেলিনা বেগম",
      motherOccupation: "গৃহিণী",
      dateOfBirth: "2014-05-12",
      gender: "Boy",
      bloodGroup: "O+",
      religion: "ইসলাম",
      birthRegNo: "20141234567890123",
      address: "তারাগঞ্জ বাজার, রংপুর",
      permanentAddress: "তারাগঞ্জ, রংপুর",
      previousSchool: "তারাগঞ্জ সরকারি প্রাথমিক বিদ্যালয়",
      previousClass: "৫ম",
      guardianName: "মোঃ সেলিম উদ্দিন",
      guardianRelation: "father",
      phone: admPhone,
      createStudentLogin: true,
      createGuardianLogin: true,
    });
    createdStudentIds.push(res.studentId);
    if (res.guardian?.guardianId) createdGuardianIds.push(res.guardian.guardianId);

    expect(res.roll).toBe(25);
    expect(res.studentLogin?.loginId).toBe(res.studentCode);
    expect(res.studentLogin?.password).toBeTruthy();
    expect(res.guardianLogin?.loginId).toBe(`88${admPhone}`);
    expect(res.guardianLogin?.password).toBeTruthy();

    const dossier = await getStudentAdmissionDossier(db, res.studentId);
    expect(dossier).not.toBeNull();
    expect(dossier?.student.name).toBe(`${tag} Full Admission`);
    expect(dossier?.student.address).toBe("তারাগঞ্জ বাজার, রংপুর");
    expect(dossier?.enrollment?.roll).toBe(25);
    expect(dossier?.enrollment?.className).toContain(`${tag} Class`);
    expect(dossier?.guardian?.hasLogin).toBe(true);
    expect(dossier?.guardian?.phone).toBe(admPhone);
  });
});
