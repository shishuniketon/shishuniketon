import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import ExcelJS from "exceljs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findPublishedByRoll, findPublishedByToken, getPublicMeritBoard, searchPublishedByQuery } from "@/lib/results/public";
import { loginEmail } from "@/lib/auth/login-email";
import { assignTeacher, createTeacher, provisionGuardianLogin } from "./accounts";
import { createExam, openMarkCollection } from "./exams";
import { buildTemplate, commitUpload, loadSectionMatrix, processUpload } from "./marks";
import { setWithheld } from "./results";
import { createSection, createSubject, importStudents } from "./setup";
import { must } from "./util";
import { approveExam, examProgress, moveToReview, publishExam, submitSubject } from "./workflow";

// Runs against the live Supabase project using throwaway data that it deletes afterwards.
const live = !!process.env.SUPABASE_SERVICE_ROLE_KEY && !!process.env.NEXT_PUBLIC_SUPABASE_URL;

describe.skipIf(!live)("result pipeline (live database)", () => {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const tag = `ZZ${Date.now()}`;
  const ids = { cls: "", sec: "", exam: "", teacherUser: "", teacher: "", session: "", bn: "", ma: "", ph: "", group: "" };
  const students: string[] = [];
  const guardianUsers: string[] = [];
  let enr: Record<number, string> = {};

  const fill = async (buf: Buffer, meta: { columns: { col: number; componentId: string }[] }, values: Record<string, number | string | null>) => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("নম্বর")!;
    for (const [key, v] of Object.entries(values)) {
      const [roll, comp] = key.split("|");
      const col = meta.columns.find((c) => c.componentId === comp)!.col;
      ws.getCell(4 + Number(roll), col).value = v;
    }
    return Buffer.from(await wb.xlsx.writeBuffer());
  };

  beforeAll(async () => {
    ids.session = must(await db.from("academic_sessions").select("id").eq("is_current", true).single()).id;
    ids.group = must(await db.from("groups").select("id").eq("name", "Science").single()).id;
    ids.cls = must(await db.from("classes").insert({ name: `${tag} Class`, display_order: 9999, eval_type: "gpa" }).select("id").single()).id;
    ids.sec = await createSection(db, { classId: ids.cls, name: "A", nameBn: "ক" });

    ids.bn = await createSubject(db, { classId: ids.cls, name: "Bangla", nameBn: "বাংলা", order: 1, components: [{ kind: "mcq", full: 30 }, { kind: "cq", full: 70 }] });
    ids.ma = await createSubject(db, { classId: ids.cls, name: "Math", nameBn: "গণিত", order: 2, components: [{ kind: "total", full: 20 }] });
    ids.ph = await createSubject(db, { classId: ids.cls, name: "Physics", nameBn: "পদার্থ", order: 3, groupId: ids.group, components: [{ kind: "total", full: 50 }] });

    const r1 = await importStudents(db, {
      sessionId: ids.session, classId: ids.cls, sectionId: ids.sec,
      rows: [
        { roll: 1, name: "রাফি হোসেন", father: "আব্দুল করিম", phone: "01711000001" },
        { roll: 2, name: "সুমাইয়া আক্তার", phone: "01711000002" },
        { roll: 3, name: "তানভীর আহমেদ" },
      ],
    });
    const r2 = await importStudents(db, {
      sessionId: ids.session, classId: ids.cls, sectionId: ids.sec, groupId: ids.group,
      rows: [{ roll: 4, name: "জান্নাতুল ফেরদৌস" }, { roll: 5, name: "ইমরান হাসান" }],
    });
    expect(r1.ok && r2.ok).toBe(true);
    const e = must(await db.from("enrollments").select("id, roll, student_id").eq("class_id", ids.cls)) as { id: string; roll: number; student_id: string }[];
    enr = Object.fromEntries(e.map((x) => [x.roll, x.id]));
    students.push(...e.map((x) => x.student_id));

    ids.exam = await createExam(db, {
      sessionId: ids.session, name: `${tag} Half-Yearly`, examType: "Half-Yearly", classIds: [ids.cls],
      defaultPassPercent: 33, passMode: "total", allowDecimal: false, subjectPass: { [ids.ma]: 40 },
    });
    await openMarkCollection(db, ids.exam);

    const t = await createTeacher(db, { email: `${tag.toLowerCase()}@example.invalid`, fullName: "Test Teacher" });
    ids.teacher = t.teacherId;
    ids.teacherUser = t.userId;
    await assignTeacher(db, { teacherId: t.teacherId, sessionId: ids.session, classId: ids.cls, sectionId: ids.sec, subjectId: ids.bn });
  });

  afterAll(async () => {
    const examSubjects = ((await db.from("exam_subjects").select("id").eq("exam_id", ids.exam)).data ?? []) as { id: string }[];
    const uploads = ((await db.from("mark_uploads").select("file_path").eq("exam_id", ids.exam)).data ?? []) as { file_path: string }[];
    if (uploads.length) await db.storage.from("uploads").remove(uploads.map((u) => u.file_path));
    await db.from("results").delete().eq("exam_id", ids.exam);
    await db.from("mark_uploads").delete().eq("exam_id", ids.exam);
    await db.from("mark_entries").delete().eq("exam_id", ids.exam);
    await db.from("subject_submissions").delete().eq("exam_id", ids.exam);
    if (examSubjects.length) await db.from("exam_components").delete().in("exam_subject_id", examSubjects.map((x) => x.id));
    await db.from("exam_subjects").delete().eq("exam_id", ids.exam);
    await db.from("exam_classes").delete().eq("exam_id", ids.exam);
    await db.from("exams").delete().eq("id", ids.exam);
    await db.from("teacher_assignments").delete().eq("class_id", ids.cls);
    await db.from("teachers").delete().eq("id", ids.teacher);
    if (ids.teacherUser) {
      await db.from("profiles").delete().eq("id", ids.teacherUser);
      await db.auth.admin.deleteUser(ids.teacherUser);
    }
    for (const u of guardianUsers) {
      await db.from("guardians").update({ profile_id: null }).eq("profile_id", u);
      await db.from("profiles").delete().eq("id", u);
      await db.auth.admin.deleteUser(u);
    }
    if (students.length) {
      const g = ((await db.from("student_guardians").select("guardian_id").in("student_id", students)).data ?? []) as { guardian_id: string }[];
      await db.from("student_guardians").delete().in("student_id", students);
      if (g.length) await db.from("guardians").delete().in("id", g.map((x) => x.guardian_id));
    }
    await db.from("enrollments").delete().eq("class_id", ids.cls);
    if (students.length) await db.from("students").delete().in("id", students);
    await db.from("sections").delete().eq("class_id", ids.cls);
    const subs = ((await db.from("subjects").select("id").eq("class_id", ids.cls)).data ?? []) as { id: string }[];
    if (subs.length) await db.from("subject_components").delete().in("subject_id", subs.map((s) => s.id));
    await db.from("subjects").delete().eq("class_id", ids.cls);
    await db.from("classes").delete().eq("id", ids.cls);
  });

  it("rejects a bad student import without saving anything", async () => {
    const r = await importStudents(db, { sessionId: ids.session, classId: ids.cls, sectionId: ids.sec, rows: [{ roll: 1, name: "Dup" }, { roll: 9, name: "" }] });
    expect(r.ok).toBe(false);
    expect(r.errors.map((x) => x.message).join("|")).toMatch(/already exists/);
    expect(r.errors.map((x) => x.message).join("|")).toMatch(/Name is blank/);
  });

  let bnUploadId = "";
  it("teacher template contains only the assigned subject", async () => {
    const t = await buildTemplate(db, { examId: ids.exam, sectionId: ids.sec, subjectIds: null, userId: ids.teacherUser, role: "teacher" });
    expect(new Set(t.meta.columns.map((c) => c.subjectId))).toEqual(new Set([ids.bn]));

    const values: Record<string, number | string | null> = {};
    const comps = t.meta.columns.map((c) => c.componentId);
    const [mcq, cq] = comps;
    Object.assign(values, {
      [`1|${mcq}`]: 27, [`1|${cq}`]: 60,
      [`2|${mcq}`]: 22, [`2|${cq}`]: 50,
      [`3|${mcq}`]: 12, // roll 3 CQ left blank on purpose
      [`4|${mcq}`]: 20, [`4|${cq}`]: 40,
      [`5|${mcq}`]: 5, [`5|${cq}`]: 10,
    });
    const file = await fill(t.buffer, t.meta, values);
    const r = await processUpload(db, { examId: ids.exam, sectionId: ids.sec, fileName: "bn.xlsx", buffer: file, userId: ids.teacherUser, role: "teacher" });
    expect(r.status).toBe("needs_decision");
    expect(r.missing).toHaveLength(1);
    expect(r.missing[0]).toMatchObject({ roll: 3, subjectName: "বাংলা", kinds: ["CQ"] });
    bnUploadId = r.uploadId!;
  });

  it("requires a decision on missing marks, then keeps them", async () => {
    await expect(commitUpload(db, { uploadId: bnUploadId, keepMissing: false, userId: ids.teacherUser })).rejects.toThrow(/missing/i);
    expect(((await db.from("mark_entries").select("id").eq("exam_id", ids.exam)).data ?? []).length).toBe(0);

    const c = await commitUpload(db, { uploadId: bnUploadId, keepMissing: true, userId: ids.teacherUser });
    expect(c.saved).toBe(10);
    const again = await commitUpload(db, { uploadId: bnUploadId, keepMissing: true, userId: ids.teacherUser });
    expect(again.alreadyCommitted).toBe(true); // idempotent
    const m = must(await db.from("mark_entries").select("status").eq("exam_id", ids.exam).eq("enrollment_id", enr[3]).eq("status", "missing_confirmed"));
    expect(m).toHaveLength(1);
  });

  it("teacher cannot upload a subject they are not assigned to", async () => {
    const t = await buildTemplate(db, { examId: ids.exam, sectionId: ids.sec, subjectIds: [ids.ma], userId: ids.teacherUser, role: "admin" });
    const r = await processUpload(db, { examId: ids.exam, sectionId: ids.sec, fileName: "ma.xlsx", buffer: t.buffer, userId: ids.teacherUser, role: "teacher" });
    expect(r.status).toBe("rejected");
    expect(r.issues[0].code).toBe("E_NOT_ASSIGNED");
    // and the template builder itself refuses
    await expect(buildTemplate(db, { examId: ids.exam, sectionId: ids.sec, subjectIds: [ids.ma], userId: ids.teacherUser, role: "teacher" })).rejects.toThrow(/not assigned/);
  });

  it("submits Bangla, then locks it against further uploads", async () => {
    const s = await submitSubject(db, { examId: ids.exam, sectionId: ids.sec, subjectId: ids.bn, userId: ids.teacherUser });
    expect(s.ok).toBe(true);
    const t = await buildTemplate(db, { examId: ids.exam, sectionId: ids.sec, subjectIds: [ids.bn], userId: ids.teacherUser, role: "admin" });
    const r = await processUpload(db, { examId: ids.exam, sectionId: ids.sec, fileName: "bn2.xlsx", buffer: t.buffer, userId: ids.teacherUser, role: "teacher" });
    expect(r.issues[0].code).toBe("E_EXAM_LOCKED");
  });

  it("admin uploads Math and group-only Physics; non-group students get no missing alert", async () => {
    const t = await buildTemplate(db, { examId: ids.exam, sectionId: ids.sec, subjectIds: [ids.ma, ids.ph], userId: ids.teacherUser, role: "admin" });
    const [ma, ph] = t.meta.columns.map((c) => c.componentId);
    const file = await fill(t.buffer, t.meta, {
      [`1|${ma}`]: 18, [`2|${ma}`]: 15, [`3|${ma}`]: 10, [`4|${ma}`]: 7, [`5|${ma}`]: 12,
      [`4|${ph}`]: 40, [`5|${ph}`]: 30, // rolls 1-3 are not in the Science group and stay blank
    });
    const r = await processUpload(db, { examId: ids.exam, sectionId: ids.sec, fileName: "ma.xlsx", buffer: file, userId: ids.teacherUser, role: "admin" });
    expect(r.status).toBe("confirmed");
    expect(r.missing).toHaveLength(0);
    await commitUpload(db, { uploadId: r.uploadId!, keepMissing: false, userId: ids.teacherUser });
    for (const sid of [ids.ma, ids.ph]) {
      expect((await submitSubject(db, { examId: ids.exam, sectionId: ids.sec, subjectId: sid, userId: ids.teacherUser })).ok).toBe(true);
    }
  });

  it("shows full progress, then reviews, approves and calculates results", async () => {
    const prog = await examProgress(db, ids.exam);
    expect(prog.every((p) => p.status === "submitted")).toBe(true);
    expect(prog.find((p) => p.subjectId === ids.bn)!.confirmedMissing).toBe(1);

    expect((await moveToReview(db, ids.exam)).ok).toBe(true);
    const a = await approveExam(db, { examId: ids.exam, userId: ids.teacherUser });
    expect(a.computed).toBe(5);

    const res = (must(await db.from("results").select("enrollment_id, status, gpa, class_position, result_subjects ( subject_id )").eq("exam_id", ids.exam)) as unknown as {
      enrollment_id: string; status: string; gpa: number | null; class_position: number | null; result_subjects: { subject_id: string }[];
    }[]);
    const by = (roll: number) => res.find((r) => r.enrollment_id === enr[roll])!;
    expect(by(1)).toMatchObject({ status: "pass", gpa: 5, class_position: 1 });
    expect(by(2)).toMatchObject({ status: "pass", gpa: 4, class_position: 2 });
    expect(by(3)).toMatchObject({ status: "incomplete", class_position: null });
    expect(by(4).status).toBe("fail"); // Math 35% < 40%
    expect(by(5).status).toBe("fail"); // Bangla 15%
    expect(by(1).result_subjects).toHaveLength(2); // no Physics for non-group student
    expect(by(4).result_subjects).toHaveLength(3);
  });

  it("blocks publishing incomplete results until withheld", async () => {
    await expect(publishExam(db, { examId: ids.exam, userId: ids.teacherUser })).rejects.toThrow(/incomplete/);
    await setWithheld(db, { examId: ids.exam, enrollmentId: enr[3], withheld: true });
    await publishExam(db, { examId: ids.exam, userId: ids.teacherUser });
  });

  it("public lookup returns published marksheets and hides withheld marks", async () => {
    const one = (await findPublishedByRoll({ examId: ids.exam, classId: ids.cls, roll: 1 }))!;
    expect(one.status).toBe("pass");
    expect(one.overall.gpa).toBe(5);
    expect(one.subjects.map((s) => s.name)).toEqual(["বাংলা", "গণিত"]);
    expect(one.subjects[0].components.map((c) => [c.kind, c.full, c.marks])).toEqual([["mcq", 30, 27], ["cq", 70, 60]]);
    expect(one.student.name).toBe("রাফি হোসেন");
    expect(JSON.stringify(one)).not.toMatch(/date_of_birth|address/);

    const byToken = await findPublishedByToken(one.token);
    expect(byToken?.student.roll).toBe(1);

    const held = (await findPublishedByRoll({ examId: ids.exam, classId: ids.cls, roll: 3 }))!;
    expect(held.status).toBe("withheld");
    expect(held.subjects).toHaveLength(0);
    expect(held.overall.totalMarks).toBeNull();

    expect(await findPublishedByRoll({ examId: ids.exam, classId: ids.cls, roll: 99 })).toBeNull();
    expect(await findPublishedByToken("0".repeat(48))).toBeNull();
    expect(await findPublishedByToken("not-a-token")).toBeNull();

    // Matrix loader pulls admitted names, student IDs & fixed yearly rolls automatically
    const adminMatrix = await loadSectionMatrix(db, { examId: ids.exam, sectionId: ids.sec, userId: ids.teacherUser, role: "admin" });
    expect(adminMatrix.students.map((s) => s.roll)).toEqual([1, 2, 3, 4, 5]);
    expect(adminMatrix.students[0].studentCode).toBe(one.student.code);
    expect(adminMatrix.subjects.length).toBeGreaterThanOrEqual(2);

    // Universal search by Roll, Student ID, and Bangla Name
    const byId = await searchPublishedByQuery({ sessionId: ids.session, classId: ids.cls, exam: `exam:${ids.exam}`, query: one.student.code });
    expect(byId.map((m) => m.studentCode)).toContain(one.student.code);
    const byName = await searchPublishedByQuery({ sessionId: ids.session, classId: ids.cls, exam: `exam:${ids.exam}`, query: "রাফি" });
    expect(byName.some((m) => m.roll === 1 && m.classPosition === 1)).toBe(true);

    // Public Merit Board lists 1st, 2nd... with fixed rolls & subject scores, while hiding withheld marks
    const board = (await getPublicMeritBoard({ examId: ids.exam, classId: ids.cls, includeTokens: true }))!;
    expect(board.rows[0].roll).toBe(1);
    expect(board.rows[0].meritPosition).toBe(1);
    expect(board.rows[1].roll).toBe(2);
    expect(board.rows[1].meritPosition).toBe(2);
    const withheldBoardRow = board.rows.find((r) => r.roll === 3)!;
    expect(withheldBoardRow.status).toBe("withheld");
    expect(Object.keys(withheldBoardRow.scores)).toHaveLength(0);
    expect(withheldBoardRow.totalMarks).toBeNull();
  });

  it("guardians sign in and see only their own child, only after publication", async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const g = (await db.from("guardians").select("id, phone, student_guardians ( student_id )").in("phone", ["01711000001", "01711000002"]).order("phone")).data as unknown as { id: string; phone: string; student_guardians: { student_id: string }[] }[];
    expect(g).toHaveLength(2);
    const logins: { loginId: string; password: string }[] = [];
    for (const x of g) {
      const l = await provisionGuardianLogin(db, x.id);
      logins.push(l);
      const prof = (await db.from("guardians").select("profile_id").eq("id", x.id).single()).data!;
      guardianUsers.push(prof.profile_id);
    }
    expect(logins[0].loginId).toBe("8801711000001");

    const asGuardian = async (i: number) => {
      const c = createClient(url, key, { auth: { persistSession: false } });
      const { error } = await c.auth.signInWithPassword({ email: loginEmail(logins[i].loginId), password: logins[i].password });
      expect(error).toBeNull();
      return c;
    };
    const portal = (c: SupabaseClient) =>
      c.from("enrollments").select("roll, students ( name ), results ( status, gpa, verify_token )").eq("is_active", true);

    const c1 = await asGuardian(0);
    const r1 = (await portal(c1)).data as unknown as { roll: number; results: { status: string; gpa: number }[] }[];
    expect(r1.map((r) => r.roll)).toEqual([1]);
    expect(r1[0].results[0]).toMatchObject({ status: "pass", gpa: 5 });

    const c2 = await asGuardian(1);
    expect(((await portal(c2)).data as unknown as { roll: number }[]).map((r) => r.roll)).toEqual([2]);
    // a guardian cannot read another child directly, nor write anything
    expect(((await c2.from("mark_entries").select("enrollment_id")).data ?? []).every((m) => m.enrollment_id === enr[2])).toBe(true);
    expect((await c1.from("students").select("id")).data).toHaveLength(1);
    const w = await c1.from("mark_entries").update({ marks: 100 }).eq("enrollment_id", enr[1]).select("id");
    expect(w.data ?? []).toHaveLength(0);
  });

  it("anonymous API users cannot read results or marks", async () => {
    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    expect(((await anon.from("results").select("id")).data ?? []).length).toBe(0);
    expect(((await anon.from("mark_entries").select("id")).data ?? []).length).toBe(0);
    expect(((await anon.from("students").select("id")).data ?? []).length).toBe(0);
  });
});
