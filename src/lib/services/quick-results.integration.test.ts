import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findPublishedByToken, getPublicMeritBoard, listSearchOptions, searchPublishedByQuery } from "@/lib/results/public";
import { loadQuickResultContext, saveQuickResultSheet } from "./quick-results";
import { saveMatrixMarks } from "./marks";
import { must } from "./util";

const live = !!process.env.SUPABASE_SERVICE_ROLE_KEY && !!process.env.NEXT_PUBLIC_SUPABASE_URL;

describe.skipIf(!live)("express quick result builder & section filter (live database)", () => {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
  const tag = `QR${Date.now()}`;

  let sessionId = "";
  let clsId = "";
  let clsNoSecId = "";
  let commentClsId = "";
  let inlineClsId = "";
  let examId = "";
  let secAId = "";
  let secBId = "";
  let unusedSecId = "";

  beforeAll(async () => {
    sessionId = must(await db.from("academic_sessions").select("id").eq("is_current", true).single()).id as string;
    clsId = must(await db.from("classes").insert({ name: `${tag} Class`, display_order: 9997, eval_type: "gpa" }).select("id").single()).id as string;
    clsNoSecId = must(await db.from("classes").insert({ name: `${tag} Empty Class`, display_order: 9998, eval_type: "gpa" }).select("id").single()).id as string;
    commentClsId = must(await db.from("classes").insert({ name: `${tag} Play Comment`, display_order: 9999, eval_type: "comment" }).select("id").single()).id as string;
  });

  afterAll(async () => {
    if (examId) {
      const { data: rs } = await db.from("results").select("id").eq("exam_id", examId);
      if (rs?.length) await db.from("result_subjects").delete().in("result_id", rs.map((r) => r.id));
      await db.from("results").delete().eq("exam_id", examId);
      await db.from("mark_entries").delete().eq("exam_id", examId);
      await db.from("subject_submissions").delete().eq("exam_id", examId);
      const { data: es } = await db.from("exam_subjects").select("id").eq("exam_id", examId);
      if (es?.length) await db.from("exam_components").delete().in("exam_subject_id", es.map((x) => x.id));
      await db.from("exam_subjects").delete().eq("exam_id", examId);
      await db.from("exam_classes").delete().eq("exam_id", examId);
      await db.from("exams").delete().eq("id", examId);
    }
    const createdClasses = [clsId, clsNoSecId, commentClsId, inlineClsId].filter(Boolean);
    if (createdClasses.length > 0) {
      const { data: enrs } = await db.from("enrollments").select("id, student_id").in("class_id", createdClasses);
      if (enrs?.length) {
        const sids = enrs.map((e) => e.student_id as string);
        await db.from("student_guardians").delete().in("student_id", sids);
        await db.from("enrollments").delete().in("id", enrs.map((e) => e.id));
        await db.from("students").delete().in("id", sids);
      }
      const { data: subs } = await db.from("subjects").select("id").in("class_id", createdClasses);
      if (subs?.length) {
        await db.from("subject_components").delete().in("subject_id", subs.map((s) => s.id));
        await db.from("subjects").delete().in("id", subs.map((s) => s.id));
      }
      await db.from("sections").delete().in("class_id", createdClasses);
      await db.from("classes").delete().in("id", createdClasses);
    }
  });

  it("creates exam, section, inline subjects & ad-hoc students without IDs, then publishes live with cascading section results", async () => {
    // Save & publish Section A directly with 0 prior students and NO studentCode provided
    const resA = await saveQuickResultSheet(db, {
      examId: "new",
      newExamName: `${tag} Half Yearly`,
      newExamType: "Half-Yearly",
      passPercent: 33,
      allowDecimal: false,
      sessionId,
      classId: clsId,
      sectionId: "new",
      newSectionName: "ক",
      columns: [
        { key: "sub-bn", subjectName: "বাংলা", kind: "total", fullMarks: 100 },
        { key: "sub-en", subjectName: "ইংরেজি", kind: "total", fullMarks: 100 },
      ],
      students: [
        { roll: 1, name: "আরিয়ান আহমেদ", marks: { "sub-bn": "৮৫", "sub-en": "90" } },
        { roll: 2, name: "নুসরাত জাহান", marks: { "sub-bn": "60", "sub-en": "70" } },
      ],
      publishLive: true,
      userId: "00000000-0000-0000-0000-000000000000",
    });

    examId = resA.examId;
    secAId = resA.sectionId;
    expect(resA.published).toBe(true);
    expect(resA.studentsSaved).toBe(2);
    expect(resA.subjectsCount).toBe(2);
    expect(resA.topRankers[0]).toMatchObject({ meritPosition: 1, roll: 1, name: "আরিয়ান আহমেদ" });

    // Add Section B with Roll 1 too, and re-publish on the same exam without touching Section A
    const ctxB = await loadQuickResultContext(db, { examId, sessionId, classId: clsId });
    expect(ctxB.columns).toHaveLength(2);
    const resB = await saveQuickResultSheet(db, {
      examId,
      passPercent: 33,
      allowDecimal: false,
      sessionId,
      classId: clsId,
      sectionId: "new",
      newSectionName: "খ",
      columns: ctxB.columns.map((c) => ({
        key: `${c.subjectId}|${c.componentId}`,
        subjectId: c.subjectId,
        componentId: c.componentId,
        subjectName: c.subjectName,
        kind: c.kind,
        fullMarks: c.fullMarks,
      })),
      students: [
        {
          roll: 1,
          name: "সিয়াম হাসান",
          marks: {
            [`${ctxB.columns[0].subjectId}|${ctxB.columns[0].componentId}`]: "95",
            [`${ctxB.columns[1].subjectId}|${ctxB.columns[1].componentId}`]: "92",
          },
        },
      ],
      publishLive: true,
      userId: "00000000-0000-0000-0000-000000000000",
    });
    secBId = resB.sectionId;

    // Merit Board filtered to Section A vs Section B strictly separates Roll 1 in each section
    const boardA = (await getPublicMeritBoard({ examId, classId: clsId, sectionId: secAId, includeTokens: true }))!;
    expect(boardA.selectedSectionName).toBe("ক");
    expect(boardA.rows.map((r) => r.name)).toEqual(["আরিয়ান আহমেদ", "নুসরাত জাহান"]);
    expect(boardA.rows[0].studentCode).toMatch(/^\d+/);

    const boardB = (await getPublicMeritBoard({ examId, classId: clsId, sectionId: secBId, includeTokens: true }))!;
    expect(boardB.selectedSectionName).toBe("খ");
    expect(boardB.rows.map((r) => r.name)).toEqual(["সিয়াম হাসান"]);

    // Search scoped by Section A Roll 1 returns ONLY Section A's Roll 1 ("আরিয়ান আহমেদ")
    const foundSecA = await searchPublishedByQuery({ sessionId, classId: clsId, sectionId: secAId, exam: `exam:${examId}`, query: "1" });
    expect(foundSecA).toHaveLength(1);
    expect(foundSecA[0].name).toBe("আরিয়ান আহমেদ");

    // Verify class-first rule on /results: no classId when requireClassSelection=true hides sections & rows
    const noClassBoard = (await getPublicMeritBoard({ examId, requireClassSelection: true }))!;
    expect(noClassBoard.selectedClassId).toBeNull();
    expect(noClassBoard.availableSections).toEqual([]);
    expect(noClassBoard.rows).toEqual([]);

    // Verify unused empty class (clsNoSecId) and unused section ("গ") are strictly excluded from public /results options & board
    unusedSecId = must(await db.from("sections").insert({ class_id: clsId, name: "গ", name_bn: "গ" }).select("id").single()).id as string;
    await db.from("exam_classes").insert({ exam_id: examId, class_id: clsNoSecId });

    const opts = await listSearchOptions();
    expect(opts.classes.some((c) => c.id === clsId)).toBe(true);
    expect(opts.classes.some((c) => c.id === clsNoSecId)).toBe(false);
    expect(opts.sections.some((s) => s.id === secAId)).toBe(true);
    expect(opts.sections.some((s) => s.id === unusedSecId)).toBe(false);

    const clsBoard = (await getPublicMeritBoard({ examId, classId: clsId, requireClassSelection: true }))!;
    expect(clsBoard.availableSections.map((s) => s.id)).not.toContain(unusedSecId);

    const emptyBoard = (await getPublicMeritBoard({ examId, classId: clsNoSecId, requireClassSelection: true }))!;
    expect(emptyBoard.selectedClassId).toBeNull();
    expect(emptyBoard.availableSections).toEqual([]);

    // Verify inline class creation + sectionId="none" hides Section completely on /results while showing merit rows
    const resInline = await saveQuickResultSheet(db, {
      examId,
      passPercent: 33,
      allowDecimal: false,
      sessionId,
      classId: "new",
      newClassName: `${tag} InlineClass`,
      sectionId: "none",
      columns: [{ key: "sub-bn", subjectName: "বাংলা", kind: "total", fullMarks: 100 }],
      students: [{ roll: 1, name: "রাহাত কবির", marks: { "sub-bn": "88" } }],
      publishLive: true,
      userId: "00000000-0000-0000-0000-000000000000",
    });
    inlineClsId = resInline.classId;
    expect(resInline.sectionId).toBe("none");
    expect(resInline.sectionName).toBe("");

    const inlineBoard = (await getPublicMeritBoard({ examId, classId: inlineClsId, requireClassSelection: true }))!;
    expect(inlineBoard.selectedClassId).toBe(inlineClsId);
    expect(inlineBoard.availableSections).toEqual([]);
    expect(inlineBoard.rows).toHaveLength(1);
    expect(inlineBoard.rows[0].sectionName).toBe("");

    // Verify MCQ + CQ component saving replaces single total cleanly & aggregates accurately
    const resMcq = await saveQuickResultSheet(db, {
      examId,
      passPercent: 33,
      allowDecimal: false,
      sessionId,
      classId: clsId,
      sectionId: secAId,
      columns: [
        { key: "bn-cq", subjectName: "বাংলা", kind: "cq", fullMarks: 70 },
        { key: "bn-mcq", subjectName: "বাংলা", kind: "mcq", fullMarks: 30 },
        { key: "en-tot", subjectName: "ইংরেজি", kind: "total", fullMarks: 100 },
      ],
      students: [
        { roll: 1, name: "আরিয়ান আহমেদ", marks: { "bn-cq": "60", "bn-mcq": "28", "en-tot": "90" } },
        { roll: 2, name: "নুসরাত জাহান", marks: { "bn-cq": "45", "bn-mcq": "22", "en-tot": "70" } },
      ],
      publishLive: true,
      userId: "00000000-0000-0000-0000-000000000000",
    });
    expect(resMcq.subjectsCount).toBe(2);
    expect(resMcq.marksSaved).toBe(6);
    expect(resMcq.topRankers[0].totalMarks).toBe(178); // (60+28)+90

    const reloadedMcq = await loadQuickResultContext(db, { examId, sessionId, classId: clsId, sectionId: secAId });
    expect(reloadedMcq.columns.map((c) => `${c.subjectName}:${c.kind}:${c.fullMarks}`)).toEqual([
      "বাংলা:cq:70",
      "বাংলা:mcq:30",
      "ইংরেজি:total:100",
    ]);

    // Verify leaving an unentered starter/extra column blank does NOT make results incomplete
    const resIgnoreEmptyCol = await saveQuickResultSheet(db, {
      examId,
      passPercent: 33,
      allowDecimal: false,
      sessionId,
      classId: inlineClsId,
      sectionId: "none",
      columns: [
        { key: "sub-bn", subjectName: "বাংলা", kind: "total", fullMarks: 100 },
        { key: "sub-empty", subjectName: "গণিত", kind: "total", fullMarks: 100 },
      ],
      students: [{ roll: 1, name: "রাহাত কবির", marks: { "sub-bn": "88", "sub-empty": "" } }],
      publishLive: true,
      userId: "00000000-0000-0000-0000-000000000000",
    });
    expect(resIgnoreEmptyCol.topRankers[0]).toMatchObject({ totalMarks: 88, roll: 1 });

    // Verify Admin adding/updating marks on an ALREADY published exam via saveMatrixMarks auto-recalculates live results
    const ctxAfter = await loadQuickResultContext(db, { examId, sessionId, classId: clsId, sectionId: secAId });
    const enrRoll1 = ctxAfter.students.find((s) => s.roll === 1)!.enrollmentId;
    const enCol = ctxAfter.columns.find((c) => c.subjectName === "ইংরেজি")!;
    const matRes = await saveMatrixMarks(db, {
      examId,
      sectionId: secAId,
      items: [{ enrollmentId: enrRoll1, subjectId: enCol.subjectId, componentId: enCol.componentId, marks: 98, status: "value" }],
      userId: "00000000-0000-0000-0000-000000000000",
      role: "admin",
    });
    expect(matRes.recalculated).toBe(true);
    const updatedBoard = (await getPublicMeritBoard({ examId, classId: clsId, sectionId: secAId, includeTokens: true }))!;
    expect(updatedBoard.rows.find((r) => r.roll === 1)?.totalMarks).toBe(186); // (60+28)+98
    const roll1Row = updatedBoard.rows.find((r) => r.roll === 1)!;
    const bnSub = updatedBoard.subjects.find((s) => s.name === "বাংলা")!;
    expect(roll1Row.scores[bnSub.id]).toMatchObject({ total: 88, fullMarks: 100, grade: "A+", gp: 5 });
    expect(roll1Row.scores[bnSub.id]?.parts?.map((p) => `${p.kind}:${p.marks}/${p.full}`)).toEqual(["cq:60/70", "mcq:28/30"]);

    // Verify Marksheet PDF data includes component-by-component breakdown + full marks
    const sheet = (await findPublishedByToken(roll1Row.token!))!;
    expect(sheet.subjects.find((s) => s.name === "বাংলা")?.components).toEqual([
      { kind: "cq", full: 70, marks: 60, absent: false },
      { kind: "mcq", full: 30, marks: 28, absent: false },
    ]);
    expect(sheet.subjects.find((s) => s.name === "ইংরেজি")?.components).toEqual([
      { kind: "total", full: 100, marks: 98, absent: false },
    ]);

    // Verify Play/Nursery class (eval_type="comment") WITH entered marks shows full subject marks, total marks, and GPA on PDF marksheet
    const resComment = await saveQuickResultSheet(db, {
      examId,
      passPercent: 33,
      allowDecimal: false,
      sessionId,
      classId: commentClsId,
      sectionId: "none",
      columns: [
        { key: "c-bn", subjectName: "বাংলা", kind: "total", fullMarks: 100 },
        { key: "c-en", subjectName: "ইংরেজি", kind: "total", fullMarks: 100 },
      ],
      students: [{ roll: 1, name: "আয়ান ইসলাম", marks: { "c-bn": "85", "c-en": "75" } }],
      publishLive: true,
      userId: "00000000-0000-0000-0000-000000000000",
    });
    expect(resComment.topRankers[0]).toMatchObject({ roll: 1, totalMarks: 160, gpa: 4.5 });

    const commentBoard = (await getPublicMeritBoard({ examId, classId: commentClsId, requireClassSelection: true }))!;
    const commentToken = commentBoard.rows[0].token!;
    const commentSheet = (await findPublishedByToken(commentToken))!;
    expect(commentSheet.subjects).toHaveLength(2);
    expect(commentSheet.subjects.map((s) => `${s.name}:${s.total}:${s.grade}:${s.gp}`)).toEqual(["বাংলা:85:A+:5", "ইংরেজি:75:A:4"]);
    expect(commentSheet.overall).toMatchObject({ totalMarks: 160, fullMarks: 200, gpa: 4.5 });

    // Even if an earlier exam left result_subjects empty & gpa=null on a comment class, build() computes marks + GPA on-the-fly from mark_entries
    await db.from("result_subjects").delete().eq("result_id", commentBoard.rows[0].resultId);
    await db.from("results").update({ total_marks: null, full_marks: null, gpa: null, grade: null }).eq("id", commentBoard.rows[0].resultId);
    const legacyRecoveredSheet = (await findPublishedByToken(commentToken))!;
    expect(legacyRecoveredSheet.subjects).toHaveLength(2);
    expect(legacyRecoveredSheet.overall).toMatchObject({ totalMarks: 160, fullMarks: 200, gpa: 4.5 });
  });
});
