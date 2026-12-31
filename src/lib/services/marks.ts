import { randomUUID } from "node:crypto";
import { parseUpload, readMeta } from "@/lib/excel/parser";
import { formatExtension, spreadsheetMime, type SpreadsheetFormat } from "@/lib/excel/tabular";
import { generateTemplate, templateFileName } from "@/lib/excel/template";
import type { ExistingMark, MissingItem, ParseExpectation, ParseOutcome, RosterRow, TemplateComponent, UploadIssue } from "@/lib/excel/types";
import { computeAndStoreResults } from "./results";
import { chunk, fetchAll, must, ServiceError, type Db } from "./util";

export interface ExamContext {
  exam: { id: string; name: string; status: string; sessionId: string; templateVersion: number; allowDecimal: boolean };
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  roster: (RosterRow & { groupId: string | null })[];
  components: TemplateComponent[];
  /** subject -> group it is restricted to (null = whole class) */
  subjectGroup: Map<string, string | null>;
}

const isApplicable = (ctx: Pick<ExamContext, "subjectGroup">, groupId: string | null, subjectId: string) => {
  const g = ctx.subjectGroup.get(subjectId) ?? null;
  return g === null || g === groupId;
};

/** Loads everything needed for one section of one exam, optionally limited to some subjects. */
export async function loadContext(db: Db, examId: string, sectionId: string, subjectIds?: string[] | null): Promise<ExamContext> {
  const exam = must(await db.from("exams").select("id, name, name_bn, status, session_id, template_version, allow_decimal").eq("id", examId).single());
  const section = must(await db.from("sections").select("id, name, name_bn, class_id, classes ( name, name_bn )").eq("id", sectionId).single()) as unknown as {
    id: string;
    name: string;
    name_bn: string | null;
    class_id: string;
    classes: { name: string; name_bn: string | null };
  };

  const es = must(
    await db
      .from("exam_subjects")
      .select("subject_id, subjects!inner ( id, name, name_bn, display_order, group_id, is_active, class_id ), exam_components ( full_marks, component_id, subject_components ( kind, display_order ) )")
      .eq("exam_id", examId)
      .eq("subjects.class_id", section.class_id)
      .eq("subjects.is_active", true),
  ) as unknown as {
    subject_id: string;
    subjects: { id: string; name: string; name_bn: string | null; display_order: number; group_id: string | null };
    exam_components: { full_marks: number; component_id: string; subject_components: { kind: string; display_order: number } }[];
  }[];

  const wanted = subjectIds ? new Set(subjectIds) : null;
  const subjectGroup = new Map<string, string | null>();
  const components: TemplateComponent[] = [];
  [...es]
    .filter((x) => !wanted || wanted.has(x.subject_id))
    .sort((a, b) => a.subjects.display_order - b.subjects.display_order || a.subjects.name.localeCompare(b.subjects.name))
    .forEach((x) => {
      subjectGroup.set(x.subject_id, x.subjects.group_id);
      [...x.exam_components]
        .sort((a, b) => a.subject_components.display_order - b.subject_components.display_order)
        .forEach((c) =>
          components.push({
            subjectId: x.subject_id,
            subjectName: x.subjects.name_bn || x.subjects.name,
            componentId: c.component_id,
            kind: c.subject_components.kind,
            full: Number(c.full_marks),
          }),
        );
    });

  const enr = must(
    await db
      .from("enrollments")
      .select("id, roll, group_id, students ( name, name_bn, student_code )")
      .eq("session_id", exam.session_id)
      .eq("section_id", sectionId)
      .eq("is_active", true)
      .order("roll"),
  ) as unknown as { id: string; roll: number; group_id: string | null; students: { name: string; name_bn: string | null; student_code: string } }[];

  const sectionName = section.name_bn || section.name;
  return {
    exam: { id: exam.id, name: exam.name_bn || exam.name, status: exam.status, sessionId: exam.session_id, templateVersion: exam.template_version, allowDecimal: exam.allow_decimal },
    classId: section.class_id,
    className: section.classes.name_bn || section.classes.name,
    sectionId,
    sectionName,
    roster: enr.map((e) => ({ enrollmentId: e.id, roll: e.roll, studentCode: e.students.student_code, name: e.students.name_bn || e.students.name, section: sectionName, groupId: e.group_id })),
    components,
    subjectGroup,
  };
}

/** Subjects a user may enter marks for in a section. null = all. */
export async function allowedSubjects(db: Db, a: { userId: string; role: string; classId: string; sectionId: string }): Promise<string[] | null> {
  if (a.role === "admin" || a.role === "super_admin") return null;
  const rows = must(
    await db
      .from("teacher_assignments")
      .select("subject_id, section_id, teachers!inner ( profile_id )")
      .eq("class_id", a.classId)
      .eq("teachers.profile_id", a.userId),
  ) as unknown as { subject_id: string | null; section_id: string | null }[];
  const mine = rows.filter((r) => r.section_id === null || r.section_id === a.sectionId);
  if (mine.some((r) => r.subject_id === null)) return null;
  return mine.map((r) => r.subject_id as string);
}

async function existingMarks(db: Db, examId: string, enrollmentIds: string[]): Promise<ExistingMark[]> {
  if (enrollmentIds.length === 0) return [];
  const out: ExistingMark[] = [];
  for (const ids of chunk(enrollmentIds, 200)) {
    const rows = await fetchAll<{ enrollment_id: string; component_id: string; marks: number | null; status: string }>((f, t) =>
      db.from("mark_entries").select("enrollment_id, component_id, marks, status").eq("exam_id", examId).in("enrollment_id", ids).range(f, t),
    );
    for (const r of rows) {
      if (r.status === "value") out.push({ enrollmentId: r.enrollment_id, componentId: r.component_id, marks: Number(r.marks) });
      else if (r.status === "absent") out.push({ enrollmentId: r.enrollment_id, componentId: r.component_id, marks: null, absent: true });
    }
  }
  return out;
}

export async function buildTemplate(db: Db, a: { examId: string; sectionId: string; subjectIds: string[] | null; userId: string; role: string; format?: SpreadsheetFormat }) {
  const format = a.format ?? "xlsx";
  const base = await loadContext(db, a.examId, a.sectionId, null);
  const isAdmin = a.role === "admin" || a.role === "super_admin";
  if (!isAdmin && base.exam.status !== "mark_collection") throw new ServiceError("Mark collection is not open for this exam");
  const allowed = await allowedSubjects(db, { userId: a.userId, role: a.role, classId: base.classId, sectionId: a.sectionId });
  const requested = a.subjectIds ?? [...new Set(base.components.map((c) => c.subjectId))];
  const subjectIds = allowed ? requested.filter((s) => allowed.includes(s)) : requested;
  if (subjectIds.length === 0) throw new ServiceError("You are not assigned to any subject of this class");

  const ctx = await loadContext(db, a.examId, a.sectionId, subjectIds);
  if (ctx.components.length === 0) throw new ServiceError("This exam has no subjects for the class");
  const existing = await existingMarks(db, a.examId, ctx.roster.map((r) => r.enrollmentId));
  const subjectNames = [...new Set(ctx.components.map((c) => c.subjectName))];
  const { buffer, meta } = await generateTemplate({
    title: `${ctx.className} · ${ctx.sectionName} · ${ctx.exam.name}`,
    examId: a.examId,
    classId: ctx.classId,
    sectionId: a.sectionId,
    version: ctx.exam.templateVersion,
    allowDecimal: ctx.exam.allowDecimal,
    roster: ctx.roster,
    components: ctx.components,
    existing,
  }, format);
  return {
    buffer,
    meta,
    format,
    fileName: templateFileName({ className: ctx.className, section: ctx.sectionName, exam: ctx.exam.name, subject: subjectNames.length === 1 ? subjectNames[0] : "all", version: ctx.exam.templateVersion }, format),
  };
}

export interface UploadResult {
  uploadId: string | null;
  status: "rejected" | "needs_decision" | "confirmed";
  issues: UploadIssue[];
  missing: MissingItem[];
  stats: ParseOutcome["stats"];
}

const BUCKET = "uploads";
async function ensureBucket(db: Db) {
  const { data } = await db.storage.getBucket(BUCKET);
  if (!data) {
    const { error } = await db.storage.createBucket(BUCKET, { public: false, fileSizeLimit: 5 * 1024 * 1024 });
    if (error && !/exists/i.test(error.message)) throw new ServiceError(error.message);
  }
}

/** Parses an uploaded file, stores the staging rows, and reports the outcome. Nothing is committed yet. */
export async function processUpload(db: Db, a: { examId: string; sectionId: string; fileName: string; buffer: Buffer; userId: string; role: string }): Promise<UploadResult> {
  const meta = await readMeta(a.buffer, a.fileName);
  const wanted = meta ? [...new Set(meta.columns.map((c) => c.subjectId))] : [];
  const ctx = await loadContext(db, a.examId, a.sectionId, wanted);
  const allowed = await allowedSubjects(db, { userId: a.userId, role: a.role, classId: ctx.classId, sectionId: a.sectionId });

  const isAdmin = a.role === "admin" || a.role === "super_admin";
  const lockedIssue = async (): Promise<UploadIssue | null> => {
    if (!isAdmin && ctx.exam.status !== "mark_collection") return { code: "E_EXAM_LOCKED", severity: "error", message: "Mark collection is closed for this exam" };
    if (isAdmin || wanted.length === 0) return null;
    const subs = must(await db.from("subject_submissions").select("subject_id, status").eq("exam_id", a.examId).eq("section_id", a.sectionId).in("subject_id", wanted)) as { subject_id: string; status: string }[];
    const locked = subs.filter((s) => s.status !== "draft");
    return locked.length ? { code: "E_EXAM_LOCKED", severity: "error", message: "A subject in this file is already submitted. Submit a change request to edit it" } : null;
  };

  const exp: ParseExpectation = {
    examId: a.examId,
    classId: ctx.classId,
    sectionId: a.sectionId,
    version: ctx.exam.templateVersion,
    allowDecimal: ctx.exam.allowDecimal,
    allowedSubjectIds: allowed,
    roster: ctx.roster,
    components: ctx.components,
    className: ctx.className,
  };

  const locked = await lockedIssue();
  let out: ParseOutcome = locked
    ? { ok: false, status: "rejected", issues: [locked], marks: [], missing: [], stats: { rows: 0, entered: 0, absent: 0, missing: 0, ignored: 0 } }
    : await parseUpload(a.buffer, a.fileName, exp);

  if (out.ok) out = dropInapplicable(out, ctx);

  // Keep a record of every attempt, including rejected ones.
  const uploadId = randomUUID();
  await ensureBucket(db);
  const ext = formatExtension(a.fileName);
  const storedFmt: SpreadsheetFormat = ext === "csv" || ext === "tsv" ? ext : "xlsx";
  const path = `${a.examId}/${uploadId}.${storedFmt}`;
  const stored = await db.storage.from(BUCKET).upload(path, a.buffer, { contentType: spreadsheetMime(storedFmt) });
  must(
    await db
      .from("mark_uploads")
      .insert({
        id: uploadId,
        exam_id: a.examId,
        class_id: ctx.classId,
        section_id: a.sectionId,
        template_version: meta?.version ?? 0,
        file_path: stored.error ? "(not stored)" : path,
        idempotency_key: randomUUID(),
        status: out.status === "confirmed" ? "confirmed" : out.status,
        row_count: out.stats.rows,
        error_count: out.issues.filter((i) => i.severity === "error").length,
        uploaded_by: a.userId,
        created_by: a.userId,
      })
      .select("id")
      .single(),
  );

  if (out.issues.length) {
    for (const part of chunk(out.issues.slice(0, 1000), 500)) {
      await db.from("mark_upload_issues").insert(part.map((i) => ({ upload_id: uploadId, code: i.code, severity: i.severity, row_no: i.row ?? null, col_no: i.col ?? null, message: i.message })));
    }
  }
  if (out.ok && out.marks.length) {
    for (const part of chunk(out.marks, 1000)) {
      must(
        await db.from("mark_upload_rows").insert(
          part.map((m) => ({
            upload_id: uploadId,
            enrollment_id: m.enrollmentId,
            subject_id: m.subjectId,
            component_id: m.componentId,
            row_no: m.row,
            col_no: m.col,
            marks: m.marks,
            status: m.status === "missing" ? null : m.status,
            is_missing: m.status === "missing",
          })),
        ),
      );
    }
  }
  return { uploadId, status: out.status, issues: out.issues, missing: out.missing, stats: out.stats };
}

/** Removes blanks (and any stray values) for subjects that do not apply to a student's group. */
function dropInapplicable(out: ParseOutcome, ctx: ExamContext): ParseOutcome {
  const group = new Map(ctx.roster.map((r) => [r.enrollmentId, r.groupId]));
  const ok = (e: string, s: string) => isApplicable(ctx, group.get(e) ?? null, s);
  const marks = out.marks.filter((m) => ok(m.enrollmentId, m.subjectId));
  const missing = out.missing.filter((m) => ok(m.enrollmentId, m.subjectId));
  const stats = {
    ...out.stats,
    entered: marks.filter((m) => m.status === "value").length,
    absent: marks.filter((m) => m.status === "absent").length,
    missing: marks.filter((m) => m.status === "missing").length,
  };
  const issues = out.issues.filter((i) => i.code !== "W_MISSING");
  for (const m of missing) issues.push({ code: "W_MISSING", severity: "warning", message: `Roll ${m.roll}, ${m.subjectName}: ${m.kinds.join(" & ")} marks missing` });
  return { ...out, marks, missing, issues, stats, status: missing.length ? "needs_decision" : "confirmed" };
}

export async function cancelUpload(db: Db, uploadId: string) {
  const u = must(await db.from("mark_uploads").select("status").eq("id", uploadId).single());
  if (u.status === "committed") throw new ServiceError("This upload is already saved");
  must(await db.from("mark_uploads").update({ status: "cancelled" }).eq("id", uploadId).select("id").single());
}

async function syncAdminResultsIfNeeded(
  db: Db,
  a: { examId: string; classId: string; sectionId: string; subjectIds: string[]; status: string; userId: string },
): Promise<boolean> {
  if (a.status !== "approved" && a.status !== "published") return false;
  const now = new Date().toISOString();
  if (a.subjectIds.length > 0) {
    must(
      await db
        .from("subject_submissions")
        .upsert(
          a.subjectIds.map((sid) => ({
            exam_id: a.examId,
            class_id: a.classId,
            section_id: a.sectionId,
            subject_id: sid,
            status: "approved",
            approved_by: a.userId,
            approved_at: now,
            updated_by: a.userId,
          })),
          { onConflict: "exam_id,section_id,subject_id" },
        )
        .select("id"),
    );
  }
  await computeAndStoreResults(db, a.examId, { userId: a.userId, fourthSubject: true });
  if (a.status === "published") {
    await db.from("results").update({ is_published: true, published_at: now, updated_by: a.userId }).eq("exam_id", a.examId);
  }
  return true;
}

/** Saves a parsed upload. All marks go in one request, so either every row is saved or none. */
export async function commitUpload(db: Db, a: { uploadId: string; keepMissing: boolean; userId: string; role?: string }) {
  const up = must(await db.from("mark_uploads").select("id, exam_id, class_id, section_id, status").eq("id", a.uploadId).single());
  if (up.status === "committed") return { alreadyCommitted: true, saved: 0 };
  if (up.status === "rejected" || up.status === "cancelled") throw new ServiceError("This upload cannot be saved");

  const isAdmin = a.role === "admin" || a.role === "super_admin";
  const exam = must(await db.from("exams").select("status").eq("id", up.exam_id).single());
  if (!isAdmin && exam.status !== "mark_collection") throw new ServiceError("Mark collection is closed for this exam");

  const rows = await fetchAll<{ enrollment_id: string; subject_id: string; component_id: string; marks: number | null; status: string | null; is_missing: boolean }>((f, t) =>
    db.from("mark_upload_rows").select("enrollment_id, subject_id, component_id, marks, status, is_missing").eq("upload_id", a.uploadId).order("row_no").order("col_no").range(f, t),
  );
  const hasMissing = rows.some((r) => r.is_missing);
  if (hasMissing && up.status === "needs_decision" && !a.keepMissing) throw new ServiceError("Decide what to do with the missing marks first");

  const subjects = [...new Set(rows.map((r) => r.subject_id))];
  if (!isAdmin) {
    const subs = must(await db.from("subject_submissions").select("subject_id, status").eq("exam_id", up.exam_id).eq("section_id", up.section_id).in("subject_id", subjects)) as { subject_id: string; status: string }[];
    if (subs.some((s) => s.status !== "draft")) throw new ServiceError("A subject in this upload has been submitted since. Submit a change request to edit it");
  }

  const entries = rows
    .filter((r) => !r.is_missing || a.keepMissing)
    .map((r) => ({
      exam_id: up.exam_id,
      enrollment_id: r.enrollment_id,
      subject_id: r.subject_id,
      component_id: r.component_id,
      marks: r.is_missing ? null : r.status === "absent" ? null : r.marks,
      status: r.is_missing ? "missing_confirmed" : r.status === "absent" ? "absent" : "value",
      created_by: a.userId,
      updated_by: a.userId,
    }));

  if (entries.length) {
    must(await db.from("mark_entries").upsert(entries, { onConflict: "exam_id,enrollment_id,subject_id,component_id" }).select("id"));
  }
  must(
    await db
      .from("subject_submissions")
      .upsert(
        subjects.map((s) => ({ exam_id: up.exam_id, class_id: up.class_id, section_id: up.section_id, subject_id: s, status: "draft", created_by: a.userId })),
        { onConflict: "exam_id,section_id,subject_id", ignoreDuplicates: true },
      )
      .select("id"),
  );
  must(await db.from("mark_uploads").update({ status: "committed" }).eq("id", a.uploadId).select("id").single());
  if (isAdmin) {
    await syncAdminResultsIfNeeded(db, { examId: up.exam_id, classId: up.class_id, sectionId: up.section_id, subjectIds: subjects, status: exam.status, userId: a.userId });
  }
  return { alreadyCommitted: false, saved: entries.length };
}

// ---------------------------------------------------------------- in-app editable grid
export interface GridEntryInput {
  enrollmentId: string;
  componentId: string;
  marks: number | null;
  status: "value" | "absent" | "clear";
}

/** Loads roster, components, existing marks, and submission status for the in-app editable grid. */
export async function loadGrid(db: Db, a: { examId: string; sectionId: string; subjectId: string; userId: string; role: string }) {
  const ctx = await loadContext(db, a.examId, a.sectionId, [a.subjectId]);
  const allowed = await allowedSubjects(db, { userId: a.userId, role: a.role, classId: ctx.classId, sectionId: a.sectionId });
  if (allowed && !allowed.includes(a.subjectId)) throw new ServiceError("আপনাকে এই বিষয়ের নম্বর দেওয়ার অনুমতি দেওয়া হয়নি।");

  const comps = ctx.components.filter((c) => c.subjectId === a.subjectId);
  const g = ctx.subjectGroup.get(a.subjectId) ?? null;
  const students = ctx.roster.filter((r) => g === null || g === r.groupId);
  const enrIds = students.map((s) => s.enrollmentId);

  const sub = await db
    .from("subject_submissions")
    .select("status")
    .eq("exam_id", a.examId)
    .eq("section_id", a.sectionId)
    .eq("subject_id", a.subjectId)
    .maybeSingle();
  const submissionStatus = (sub.data?.status as "draft" | "submitted" | "approved" | undefined) ?? "pending";

  const entries = enrIds.length
    ? await fetchAll<{ enrollment_id: string; component_id: string; marks: number | null; status: string }>((f, t) =>
        db
          .from("mark_entries")
          .select("enrollment_id, component_id, marks, status")
          .eq("exam_id", a.examId)
          .eq("subject_id", a.subjectId)
          .in("enrollment_id", enrIds)
          .order("id")
          .range(f, t),
      )
    : [];

  return {
    exam: ctx.exam,
    classId: ctx.classId,
    className: ctx.className,
    sectionName: ctx.sectionName,
    subjectName: comps[0]?.subjectName ?? "",
    submissionStatus,
    components: comps,
    students,
    marks: entries.map((e) => ({ enrollmentId: e.enrollment_id, componentId: e.component_id, marks: e.marks == null ? null : Number(e.marks), status: e.status })),
  };
}

export interface MatrixEntryInput extends GridEntryInput {
  subjectId: string;
}

/** Loads all admitted students (with ID, fixed yearly roll & name) and all allowed subjects side-by-side for single-screen entry. */
export async function loadSectionMatrix(db: Db, a: { examId: string; sectionId: string; userId: string; role: string }) {
  const base = await loadContext(db, a.examId, a.sectionId, null);
  const allowed = await allowedSubjects(db, { userId: a.userId, role: a.role, classId: base.classId, sectionId: a.sectionId });
  const visibleComps = allowed ? base.components.filter((c) => allowed.includes(c.subjectId)) : base.components;

  const subjectMap = new Map<
    string,
    { subjectId: string; subjectName: string; groupId: string | null; components: { componentId: string; kind: string; full: number }[] }
  >();
  for (const c of visibleComps) {
    const cur = subjectMap.get(c.subjectId) ?? {
      subjectId: c.subjectId,
      subjectName: c.subjectName,
      groupId: base.subjectGroup.get(c.subjectId) ?? null,
      components: [],
    };
    cur.components.push({ componentId: c.componentId, kind: c.kind, full: c.full });
    subjectMap.set(c.subjectId, cur);
  }
  const subjects = [...subjectMap.values()];
  const subjectIds = subjects.map((s) => s.subjectId);

  const subRes = subjectIds.length
    ? await db.from("subject_submissions").select("subject_id, status").eq("exam_id", a.examId).eq("section_id", a.sectionId).in("subject_id", subjectIds)
    : { data: [] };
  const submissionBySubject: Record<string, string> = {};
  for (const r of (subRes.data ?? []) as { subject_id: string; status: string }[]) {
    submissionBySubject[r.subject_id] = r.status;
  }

  const enrIds = base.roster.map((r) => r.enrollmentId);
  const entries =
    enrIds.length && subjectIds.length
      ? await fetchAll<{ enrollment_id: string; subject_id: string; component_id: string; marks: number | null; status: string }>((f, t) =>
          db
            .from("mark_entries")
            .select("enrollment_id, subject_id, component_id, marks, status")
            .eq("exam_id", a.examId)
            .in("subject_id", subjectIds)
            .in("enrollment_id", enrIds)
            .order("id")
            .range(f, t),
        )
      : [];

  return {
    exam: base.exam,
    classId: base.classId,
    className: base.className,
    sectionName: base.sectionName,
    subjects: subjects.map((s) => ({ ...s, submissionStatus: (submissionBySubject[s.subjectId] ?? "pending") as "pending" | "draft" | "submitted" | "approved" })),
    students: base.roster.map((r) => ({ enrollmentId: r.enrollmentId, roll: r.roll, studentCode: r.studentCode, name: r.name, groupId: r.groupId })),
    marks: entries.map((e) => ({
      enrollmentId: e.enrollment_id,
      subjectId: e.subject_id,
      componentId: e.component_id,
      marks: e.marks == null ? null : Number(e.marks),
      status: e.status,
    })),
  };
}

async function applySubjectMarkEntries(
  db: Db,
  a: { examId: string; sectionId: string; subjectId: string; items: GridEntryInput[]; userId: string; role: string; allowDecimal: boolean; classId: string; rosterIds: Set<string>; comps: Map<string, TemplateComponent>; isAdmin: boolean; submitStatus?: "draft" | "submitted" },
) {
  if (!a.isAdmin) {
    const sub = await db
      .from("subject_submissions")
      .select("status")
      .eq("exam_id", a.examId)
      .eq("section_id", a.sectionId)
      .eq("subject_id", a.subjectId)
      .maybeSingle();
    if (sub.data && sub.data.status !== "draft") {
      throw new ServiceError("এই বিষয়ের নম্বর ইতিমধ্যে জমা হয়েছে। পরিবর্তনের জন্য অনুরোধ পাঠান।");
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
  const toClear: { enrollmentId: string; componentId: string }[] = [];

  for (const item of a.items) {
    if (!a.rosterIds.has(item.enrollmentId)) continue;
    const comp = a.comps.get(item.componentId);
    if (!comp) continue;

    if (item.status === "clear") {
      toClear.push({ enrollmentId: item.enrollmentId, componentId: item.componentId });
      continue;
    }
    if (item.status === "absent") {
      toUpsert.push({
        exam_id: a.examId,
        enrollment_id: item.enrollmentId,
        subject_id: a.subjectId,
        component_id: item.componentId,
        marks: null,
        status: "absent",
        created_by: a.userId,
        updated_by: a.userId,
      });
      continue;
    }
    if (item.marks == null || Number.isNaN(item.marks)) continue;
    if (item.marks < 0) throw new ServiceError("নম্বর ০-এর কম হতে পারে না।");
    if (item.marks > comp.full) throw new ServiceError(`${comp.subjectName} (${comp.kind.toUpperCase()}): ${item.marks} লেখা হয়েছে, কিন্তু পূর্ণমান ${comp.full}।`);
    if (!a.allowDecimal && !Number.isInteger(item.marks)) throw new ServiceError("এই পরীক্ষায় দশমিক নম্বর অনুমোদিত নয়।");

    toUpsert.push({
      exam_id: a.examId,
      enrollment_id: item.enrollmentId,
      subject_id: a.subjectId,
      component_id: item.componentId,
      marks: item.marks,
      status: "value",
      created_by: a.userId,
      updated_by: a.userId,
    });
  }

  for (const c of toClear) {
    await db
      .from("mark_entries")
      .delete()
      .eq("exam_id", a.examId)
      .eq("enrollment_id", c.enrollmentId)
      .eq("subject_id", a.subjectId)
      .eq("component_id", c.componentId);
  }
  for (const part of chunk(toUpsert, 500)) {
    must(await db.from("mark_entries").upsert(part, { onConflict: "exam_id,enrollment_id,subject_id,component_id" }).select("id"));
  }
  must(
    await db
      .from("subject_submissions")
      .upsert(
        { exam_id: a.examId, class_id: a.classId, section_id: a.sectionId, subject_id: a.subjectId, status: "draft", created_by: a.userId },
        { onConflict: "exam_id,section_id,subject_id", ignoreDuplicates: true },
      )
      .select("id"),
  );
  return { saved: toUpsert.length, cleared: toClear.length };
}

/** Saves marks entered directly in the in-app editable grid (single subject). */
export async function saveGridMarks(
  db: Db,
  a: { examId: string; sectionId: string; subjectId: string; items: GridEntryInput[]; userId: string; role: string },
) {
  const ctx = await loadContext(db, a.examId, a.sectionId, [a.subjectId]);
  const isAdmin = a.role === "admin" || a.role === "super_admin";
  if (!isAdmin && ctx.exam.status !== "mark_collection") throw new ServiceError("এই পরীক্ষায় নম্বর সংগ্রহ বন্ধ আছে।");

  const allowed = await allowedSubjects(db, { userId: a.userId, role: a.role, classId: ctx.classId, sectionId: a.sectionId });
  if (allowed && !allowed.includes(a.subjectId)) throw new ServiceError("আপনাকে এই বিষয়ের নম্বর দেওয়ার অনুমতি দেওয়া হয়নি।");

  const r = await applySubjectMarkEntries(db, {
    examId: a.examId,
    sectionId: a.sectionId,
    subjectId: a.subjectId,
    items: a.items,
    userId: a.userId,
    role: a.role,
    allowDecimal: ctx.exam.allowDecimal,
    classId: ctx.classId,
    rosterIds: new Set(ctx.roster.map((r) => r.enrollmentId)),
    comps: new Map(ctx.components.filter((c) => c.subjectId === a.subjectId).map((c) => [c.componentId, c])),
    isAdmin,
  });
  const recalculated = isAdmin
    ? await syncAdminResultsIfNeeded(db, { examId: a.examId, classId: ctx.classId, sectionId: a.sectionId, subjectIds: [a.subjectId], status: ctx.exam.status, userId: a.userId })
    : false;
  return { ...r, recalculated, examStatus: ctx.exam.status };
}

/** Saves marks across all visible subjects of a section at once from the unified Marks Matrix. */
export async function saveMatrixMarks(
  db: Db,
  a: { examId: string; sectionId: string; items: MatrixEntryInput[]; submitAll?: boolean; userId: string; role: string },
) {
  const subjectIds = [...new Set(a.items.map((x) => x.subjectId))];
  const ctx = await loadContext(db, a.examId, a.sectionId, subjectIds.length ? subjectIds : null);
  const isAdmin = a.role === "admin" || a.role === "super_admin";
  if (!isAdmin && ctx.exam.status !== "mark_collection") throw new ServiceError("এই পরীক্ষায় নম্বর সংগ্রহ বন্ধ আছে।");

  const allowed = await allowedSubjects(db, { userId: a.userId, role: a.role, classId: ctx.classId, sectionId: a.sectionId });
  if (allowed) {
    const unauthorized = subjectIds.filter((sid) => !allowed.includes(sid));
    if (unauthorized.length) throw new ServiceError("আপনাকে এই বিষয়ের নম্বর দেওয়ার অনুমতি দেওয়া হয়নি।");
  }

  const bySubject = new Map<string, GridEntryInput[]>();
  for (const item of a.items) {
    const list = bySubject.get(item.subjectId) ?? [];
    list.push({ enrollmentId: item.enrollmentId, componentId: item.componentId, marks: item.marks, status: item.status });
    bySubject.set(item.subjectId, list);
  }

  let totalSaved = 0;
  let totalCleared = 0;
  for (const [subjectId, subItems] of bySubject) {
    const g = ctx.subjectGroup.get(subjectId) ?? null;
    const eligibleRoster = new Set(ctx.roster.filter((r) => g === null || g === r.groupId).map((r) => r.enrollmentId));
    const comps = new Map(ctx.components.filter((c) => c.subjectId === subjectId).map((c) => [c.componentId, c]));
    const r = await applySubjectMarkEntries(db, {
      examId: a.examId,
      sectionId: a.sectionId,
      subjectId,
      items: subItems,
      userId: a.userId,
      role: a.role,
      allowDecimal: ctx.exam.allowDecimal,
      classId: ctx.classId,
      rosterIds: eligibleRoster,
      comps,
      isAdmin,
    });
    totalSaved += r.saved;
    totalCleared += r.cleared;
  }

  let submittedCount = 0;
  const incompleteSubjects: string[] = [];
  if (a.submitAll && ctx.exam.status === "mark_collection" && subjectIds.length > 0) {
    const entries = await fetchAll<{ enrollment_id: string; subject_id: string; component_id: string }>((f, t) =>
      db
        .from("mark_entries")
        .select("enrollment_id, subject_id, component_id")
        .eq("exam_id", a.examId)
        .in("subject_id", subjectIds)
        .in("enrollment_id", ctx.roster.map((r) => r.enrollmentId))
        .order("id")
        .range(f, t),
    );
    const have = new Set(entries.map((e) => `${e.subject_id}|${e.enrollment_id}|${e.component_id}`));
    for (const sid of subjectIds) {
      const comps = ctx.components.filter((c) => c.subjectId === sid);
      const g = ctx.subjectGroup.get(sid) ?? null;
      const students = ctx.roster.filter((r) => g === null || g === r.groupId);
      const complete = students.length > 0 && comps.length > 0 && students.every((s) => comps.every((c) => have.has(`${sid}|${s.enrollmentId}|${c.componentId}`)));
      if (complete) {
        must(
          await db
            .from("subject_submissions")
            .upsert(
              { exam_id: a.examId, class_id: ctx.classId, section_id: a.sectionId, subject_id: sid, status: "submitted", submitted_by: a.userId, submitted_at: new Date().toISOString(), updated_by: a.userId },
              { onConflict: "exam_id,section_id,subject_id" },
            )
            .select("id"),
        );
        submittedCount++;
      } else {
        incompleteSubjects.push(comps[0]?.subjectName ?? sid);
      }
    }
  }

  const recalculated = isAdmin
    ? await syncAdminResultsIfNeeded(db, { examId: a.examId, classId: ctx.classId, sectionId: a.sectionId, subjectIds, status: ctx.exam.status, userId: a.userId })
    : false;

  return { saved: totalSaved, cleared: totalCleared, subjectsCount: bySubject.size, submittedCount, incompleteSubjects, recalculated, examStatus: ctx.exam.status };
}

