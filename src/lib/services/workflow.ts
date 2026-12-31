import { computeAndStoreResults } from "./results";
import { loadContext } from "./marks";
import { fetchAll, must, ServiceError, type Db } from "./util";

/** A teacher marks a subject of a section as finished. Every student must have an entry. */
export async function submitSubject(db: Db, a: { examId: string; sectionId: string; subjectId: string; userId: string }) {
  const ctx = await loadContext(db, a.examId, a.sectionId, [a.subjectId]);
  if (ctx.exam.status !== "mark_collection") throw new ServiceError("Mark collection is not open for this exam");
  const comps = ctx.components.filter((c) => c.subjectId === a.subjectId);
  if (comps.length === 0) throw new ServiceError("This subject is not part of the exam");

  const students = ctx.roster.filter((r) => {
    const g = ctx.subjectGroup.get(a.subjectId) ?? null;
    return g === null || g === r.groupId;
  });
  const entries = await fetchAll<{ enrollment_id: string; component_id: string }>((f, t) =>
    db.from("mark_entries").select("enrollment_id, component_id").eq("exam_id", a.examId).eq("subject_id", a.subjectId).in("enrollment_id", students.map((s) => s.enrollmentId)).order("id").range(f, t),
  );
  const have = new Set(entries.map((e) => `${e.enrollment_id}|${e.component_id}`));
  const notEntered = students.filter((s) => comps.some((c) => !have.has(`${s.enrollmentId}|${c.componentId}`)));
  if (notEntered.length) {
    return { ok: false as const, notEntered: notEntered.map((s) => ({ roll: s.roll, name: s.name })) };
  }
  must(
    await db
      .from("subject_submissions")
      .upsert(
        { exam_id: a.examId, class_id: ctx.classId, section_id: a.sectionId, subject_id: a.subjectId, status: "submitted", submitted_by: a.userId, submitted_at: new Date().toISOString(), updated_by: a.userId },
        { onConflict: "exam_id,section_id,subject_id" },
      )
      .select("id"),
  );
  return { ok: true as const, notEntered: [] };
}

/** Admin only. Lets a teacher edit again, for example after an approved correction request. */
export async function reopenSubmission(db: Db, a: { examId: string; sectionId: string; subjectId: string; userId: string }) {
  const exam = must(await db.from("exams").select("status").eq("id", a.examId).single());
  if (exam.status === "published") throw new ServiceError("Results are published. Corrections must create a new marksheet version");
  must(
    await db
      .from("subject_submissions")
      .update({ status: "draft", submitted_at: null, submitted_by: null, approved_at: null, approved_by: null, updated_by: a.userId })
      .eq("exam_id", a.examId)
      .eq("section_id", a.sectionId)
      .eq("subject_id", a.subjectId)
      .select("id")
      .single(),
  );
  if (exam.status !== "mark_collection") must(await db.from("exams").update({ status: "mark_collection" }).eq("id", a.examId).select("id").single());
}

export interface ProgressRow {
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  subjectId: string;
  subjectName: string;
  status: "pending" | "draft" | "submitted" | "approved";
  entered: number;
  expected: number;
  confirmedMissing: number;
}

/** Per section and subject: who has submitted, who is still drafting, who has not started. */
export async function examProgress(db: Db, examId: string): Promise<ProgressRow[]> {
  const exam = must(await db.from("exams").select("session_id").eq("id", examId).single());
  const classes = must(await db.from("exam_classes").select("class_id, classes ( name, name_bn )").eq("exam_id", examId)) as unknown as { class_id: string; classes: { name: string; name_bn: string | null } }[];
  const classIds = classes.map((c) => c.class_id);
  const [sections, es, subs, enr, entries] = await Promise.all([
    db.from("sections").select("id, name, name_bn, class_id").in("class_id", classIds).eq("is_active", true).order("name"),
    db.from("exam_subjects").select("subject_id, subjects!inner ( id, name, name_bn, class_id, group_id, display_order, is_active ), exam_components ( component_id )").eq("exam_id", examId).eq("subjects.is_active", true),
    db.from("subject_submissions").select("section_id, subject_id, status").eq("exam_id", examId),
    db.from("enrollments").select("id, section_id, group_id").eq("session_id", exam.session_id).in("class_id", classIds).eq("is_active", true),
    fetchAll<{ enrollment_id: string; subject_id: string; status: string }>((f, t) => db.from("mark_entries").select("enrollment_id, subject_id, status").eq("exam_id", examId).order("id").range(f, t)),
  ]);
  const secs = must(sections) as { id: string; name: string; name_bn: string | null; class_id: string }[];
  const subjects = must(es) as unknown as { subject_id: string; subjects: { name: string; name_bn: string | null; class_id: string; group_id: string | null; display_order: number }; exam_components: unknown[] }[];
  const subStatus = new Map((must(subs) as { section_id: string; subject_id: string; status: string }[]).map((s) => [`${s.section_id}|${s.subject_id}`, s.status]));
  const enrollments = must(enr) as { id: string; section_id: string; group_id: string | null }[];
  const entryCount = new Map<string, number>();
  const missingCount = new Map<string, number>();
  for (const e of entries) {
    const k = `${e.enrollment_id}|${e.subject_id}`;
    entryCount.set(k, (entryCount.get(k) ?? 0) + 1);
    if (e.status === "missing_confirmed") missingCount.set(k, (missingCount.get(k) ?? 0) + 1);
  }

  const rows: ProgressRow[] = [];
  for (const sec of secs) {
    const cls = classes.find((c) => c.class_id === sec.class_id)!;
    const students = enrollments.filter((e) => e.section_id === sec.id);
    for (const s of subjects.filter((x) => x.subjects.class_id === sec.class_id).sort((a, b) => a.subjects.display_order - b.subjects.display_order)) {
      const applicable = students.filter((st) => s.subjects.group_id === null || s.subjects.group_id === st.group_id);
      const need = s.exam_components.length;
      let entered = 0;
      let missing = 0;
      for (const st of applicable) {
        entered += entryCount.get(`${st.id}|${s.subject_id}`) ?? 0;
        missing += missingCount.get(`${st.id}|${s.subject_id}`) ?? 0;
      }
      rows.push({
        classId: sec.class_id,
        className: cls.classes.name_bn || cls.classes.name,
        sectionId: sec.id,
        sectionName: sec.name_bn || sec.name,
        subjectId: s.subject_id,
        subjectName: s.subjects.name_bn || s.subjects.name,
        status: (subStatus.get(`${sec.id}|${s.subject_id}`) as ProgressRow["status"]) ?? "pending",
        entered,
        expected: applicable.length * need,
        confirmedMissing: missing,
      });
    }
  }
  return rows;
}

/** Moves the exam to review once every subject is submitted. */
export async function moveToReview(db: Db, examId: string) {
  const rows = await examProgress(db, examId);
  const pending = rows.filter((r) => r.status === "pending" || r.status === "draft");
  if (pending.length) return { ok: false as const, pending };
  must(await db.from("exams").update({ status: "review" }).eq("id", examId).eq("status", "mark_collection").select("id").single());
  return { ok: true as const, pending: [] };
}

/** Admin approval: locks subjects, calculates GPA, merit lists and results. */
export async function approveExam(db: Db, a: { examId: string; userId: string; fourthSubject?: boolean }) {
  const exam = must(await db.from("exams").select("status").eq("id", a.examId).single());
  if (exam.status !== "review") throw new ServiceError("Move the exam to review first. Every subject must be submitted");
  const res = await computeAndStoreResults(db, a.examId, { userId: a.userId, fourthSubject: a.fourthSubject });
  must(await db.from("subject_submissions").update({ status: "approved", approved_by: a.userId, approved_at: new Date().toISOString() }).eq("exam_id", a.examId).select("id"));
  must(await db.from("exams").update({ status: "approved", updated_by: a.userId }).eq("id", a.examId).select("id").single());
  return res;
}

/** Makes results visible to students and guardians. */
export async function publishExam(db: Db, a: { examId: string; userId: string; allowIncomplete?: boolean }) {
  const exam = must(await db.from("exams").select("status").eq("id", a.examId).single());
  if (exam.status !== "approved") throw new ServiceError("Approve the exam before publishing");
  const { count, error } = await db.from("results").select("id", { count: "exact", head: true }).eq("exam_id", a.examId).eq("status", "incomplete");
  if (error) throw new ServiceError(error.message);
  if ((count ?? 0) > 0 && !a.allowIncomplete) {
    throw new ServiceError(`${count} student(s) have incomplete results. Enter the marks, or withhold their results, or confirm publishing them as incomplete`);
  }
  const now = new Date().toISOString();
  must(await db.from("results").update({ is_published: true, published_at: now, updated_by: a.userId }).eq("exam_id", a.examId).select("id"));
  must(await db.from("exams").update({ status: "published", updated_by: a.userId }).eq("id", a.examId).select("id").single());
}

/** Finds teachers assigned to pending/draft subjects of an exam for 1-click reminders. */
export async function pendingTeacherReminders(db: Db, examId: string) {
  const exam = must(await db.from("exams").select("name, name_bn, session_id").eq("id", examId).single());
  const progress = await examProgress(db, examId);
  const pending = progress.filter((p) => p.status === "pending" || p.status === "draft");
  if (pending.length === 0) return [];

  const assigns = must(
    await db
      .from("teacher_assignments")
      .select("class_id, section_id, subject_id, teachers ( id, profile_id, profiles ( full_name, phone ) )")
      .eq("session_id", exam.session_id),
  ) as unknown as {
    class_id: string;
    section_id: string | null;
    subject_id: string | null;
    teachers: { id: string; profile_id: string; profiles: { full_name: string; phone: string | null } | null } | null;
  }[];

  const byTeacher = new Map<string, { profileId: string; name: string; phone: string | null; items: string[] }>();
  for (const p of pending) {
    const matched = assigns.filter(
      (a) =>
        a.teachers &&
        a.class_id === p.classId &&
        (a.section_id === null || a.section_id === p.sectionId) &&
        (a.subject_id === null || a.subject_id === p.subjectId),
    );
    for (const m of matched) {
      const pid = m.teachers!.profile_id;
      const cur = byTeacher.get(pid) ?? {
        profileId: pid,
        name: m.teachers!.profiles?.full_name ?? "শিক্ষক",
        phone: m.teachers!.profiles?.phone ?? null,
        items: [],
      };
      cur.items.push(`${p.className} (${p.sectionName}) - ${p.subjectName}`);
      byTeacher.set(pid, cur);
    }
  }
  const examName = exam.name_bn || exam.name;
  return [...byTeacher.values()].map((t) => ({
    ...t,
    message: `আসসালামু আলাইকুম ${t.name}। "${examName}" পরীক্ষার এই বিষয়গুলোর নম্বর এন্ট্রি ও জমা এখনো বাকি আছে: ${t.items.slice(0, 5).join(", ")}${t.items.length > 5 ? ` ও আরও ${t.items.length - 5}টি` : ""}। অনুগ্রহ করে দ্রুত জমা দিন।`,
  }));
}

/** Sends in-app notification to all teachers with pending mark submissions in an exam. */
export async function notifyPendingTeachers(db: Db, examId: string) {
  const list = await pendingTeacherReminders(db, examId);
  if (list.length === 0) return 0;
  try {
    await db.from("notifications").insert(
      list.map((t) => ({
        user_id: t.profileId,
        kind: "reminder",
        title: "নম্বর জমার রিমাইন্ডার",
        body: t.message,
        link: `/staff/exams/${examId}/entry`,
      })),
    );
  } catch {
    // ignore if notifications table not yet created
  }
  return list.length;
}

/** Analytics summary for an exam: pass rate, total counts, and weakest subjects. */
export async function examAnalytics(db: Db, examId: string) {
  type AnalyticsRow = {
    status: string;
    percent: number | null;
    result_subjects: { total: number | null; full_marks: number | null; passed: boolean | null; absent: boolean; subjects: { id: string; name: string; name_bn: string | null } | null }[];
  };
  const results = (await fetchAll<AnalyticsRow>((f, t) =>
    db
      .from("results")
      .select("status, percent, result_subjects ( total, full_marks, passed, absent, subjects ( id, name, name_bn ) )")
      .eq("exam_id", examId)
      .order("id")
      .range(f, t) as unknown as PromiseLike<{ data: AnalyticsRow[] | null; error: { message: string } | null }>,
  )) ?? [];

  const total = results.length;
  const pass = results.filter((r) => r.status === "pass").length;
  const fail = results.filter((r) => r.status === "fail").length;
  const incomplete = results.filter((r) => r.status === "incomplete" || r.status === "withheld").length;

  const subMap = new Map<string, { name: string; count: number; passed: number; sumPct: number }>();
  for (const r of results) {
    for (const rs of r.result_subjects ?? []) {
      if (!rs.subjects || rs.passed === null) continue;
      const cur = subMap.get(rs.subjects.id) ?? { name: rs.subjects.name_bn || rs.subjects.name, count: 0, passed: 0, sumPct: 0 };
      cur.count++;
      if (rs.passed) cur.passed++;
      if (rs.total != null && rs.full_marks) cur.sumPct += (Number(rs.total) / Number(rs.full_marks)) * 100;
      subMap.set(rs.subjects.id, cur);
    }
  }
  const subjects = [...subMap.values()]
    .map((s) => ({
      name: s.name,
      students: s.count,
      passRate: s.count ? Math.round((s.passed / s.count) * 1000) / 10 : 0,
      avgPercent: s.count ? Math.round((s.sumPct / s.count) * 10) / 10 : 0,
    }))
    .sort((a, b) => a.passRate - b.passRate || a.avgPercent - b.avgPercent);

  return {
    total,
    pass,
    fail,
    incomplete,
    passRate: pass + fail > 0 ? Math.round((pass / (pass + fail)) * 1000) / 10 : 0,
    subjects,
  };
}

