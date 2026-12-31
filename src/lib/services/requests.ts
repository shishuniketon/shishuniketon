import { randomBytes } from "node:crypto";
import { allowedSubjects } from "./marks";
import { computeAndStoreResults } from "./results";
import { must, ServiceError, type Db } from "./util";

export type RequestType = "leave" | "mark_correction" | "profile_update" | "class_subject_change" | "other";

export async function notify(db: Db, userIds: string[], n: { kind: string; title: string; body?: string; link?: string }) {
  if (userIds.length === 0) return;
  must(await db.from("notifications").insert(userIds.map((user_id) => ({ user_id, kind: n.kind, title: n.title, body: n.body ?? null, link: n.link ?? null }))).select("id"));
}

export async function adminIds(db: Db): Promise<string[]> {
  const rows = must(await db.from("profiles").select("id").in("role", ["admin", "super_admin"]).eq("is_active", true));
  return (rows as { id: string }[]).map((r) => r.id);
}

export interface MarkCorrection {
  examId: string;
  sectionId: string;
  roll: number;
  subjectId: string;
  kind: string;
  newMarks: number;
}

/** A teacher asks to change a submitted mark. Old value and ids are resolved now, so the admin sees exactly what changes. */
export async function fileRequest(
  db: Db,
  a: { userId: string; role: string; type: RequestType; reason: string; correction?: MarkCorrection; note?: string },
) {
  if (!a.reason.trim()) throw new ServiceError("Please give a reason");
  let payload: Record<string, unknown> = a.note ? { note: a.note } : {};

  if (a.type === "mark_correction") {
    const c = a.correction;
    if (!c) throw new ServiceError("Correction details are required");
    const sec = must(await db.from("sections").select("class_id").eq("id", c.sectionId).single());
    const allowed = await allowedSubjects(db, { userId: a.userId, role: a.role, classId: sec.class_id, sectionId: c.sectionId });
    if (allowed && !allowed.includes(c.subjectId)) throw new ServiceError("You are not authorized to correct marks for this subject");

    const exam = must(await db.from("exams").select("session_id, status").eq("id", c.examId).single());
    const enr = must(await db.from("enrollments").select("id, students ( name, name_bn )").eq("session_id", exam.session_id).eq("section_id", c.sectionId).eq("roll", c.roll).maybeSingle());
    if (!enr) throw new ServiceError(`No student with roll ${c.roll} in this section`);
    const comp = must(await db.from("subject_components").select("id").eq("subject_id", c.subjectId).eq("kind", c.kind).maybeSingle());
    if (!comp) throw new ServiceError("This subject has no such mark component");
    const ec = must(await db.from("exam_components").select("full_marks, exam_subjects!inner ( exam_id, subject_id )").eq("component_id", comp.id).eq("exam_subjects.exam_id", c.examId).maybeSingle());
    if (!ec) throw new ServiceError("This component is not part of the exam");
    if (!(c.newMarks >= 0) || c.newMarks > Number(ec.full_marks)) throw new ServiceError(`Marks must be between 0 and ${ec.full_marks}`);
    const old = must(await db.from("mark_entries").select("marks, status").eq("exam_id", c.examId).eq("enrollment_id", enr.id).eq("subject_id", c.subjectId).eq("component_id", comp.id).maybeSingle());
    const stu = enr.students as unknown as { name: string; name_bn: string | null };
    payload = {
      ...payload,
      examId: c.examId,
      sectionId: c.sectionId,
      enrollmentId: enr.id,
      subjectId: c.subjectId,
      componentId: comp.id,
      roll: c.roll,
      studentName: stu.name_bn || stu.name,
      oldMarks: old?.marks ?? null,
      oldStatus: old?.status ?? null,
      newMarks: c.newMarks,
    };
  }

  const r = must(await db.from("change_requests").insert({ type: a.type, requester_id: a.userId, payload, reason: a.reason.trim(), created_by: a.userId }).select("id").single());
  await notify(db, await adminIds(db), { kind: "request", title: "নতুন অনুরোধ", body: a.reason.trim().slice(0, 140), link: "/staff/requests" });
  return r.id as string;
}

/** Admin decision. Approving a mark correction updates the mark, recalculates results and issues a new marksheet token. */
export async function reviewRequest(db: Db, a: { id: string; adminId: string; approve: boolean; note?: string }) {
  const req = must(await db.from("change_requests").select("*").eq("id", a.id).single());
  if (req.status !== "pending") throw new ServiceError("This request has already been decided");
  const p = req.payload as Record<string, string | number | null>;

  if (a.approve && req.type === "mark_correction") {
    const exam = must(await db.from("exams").select("status").eq("id", p.examId as string).single());
    must(
      await db
        .from("mark_entries")
        .upsert(
          { exam_id: p.examId, enrollment_id: p.enrollmentId, subject_id: p.subjectId, component_id: p.componentId, marks: p.newMarks, status: "value", updated_by: a.adminId, created_by: a.adminId },
          { onConflict: "exam_id,enrollment_id,subject_id,component_id" },
        )
        .select("id"),
    );
    if (["approved", "published"].includes(exam.status)) {
      const before = await db.from("results").select("*").eq("exam_id", p.examId as string).eq("enrollment_id", p.enrollmentId as string).maybeSingle();
      await computeAndStoreResults(db, p.examId as string, { userId: a.adminId });
      if (before.data) {
        // Archive the old version and invalidate its QR token so a superseded marksheet cannot pass verification.
        await db.from("result_versions").insert({ result_id: before.data.id, calc_version: before.data.calc_version, snapshot: before.data, superseded_at: new Date().toISOString() });
        await db.from("results").update({ verify_token: randomBytes(24).toString("hex") }).eq("id", before.data.id);
      }
    }
  }

  must(await db.from("change_requests").update({ status: a.approve ? "approved" : "rejected", reviewer_id: a.adminId, review_note: a.note ?? null, reviewed_at: new Date().toISOString(), updated_by: a.adminId }).eq("id", a.id).select("id").single());
  await notify(db, [req.requester_id], {
    kind: "request_result",
    title: a.approve ? "আপনার অনুরোধ অনুমোদিত হয়েছে" : "আপনার অনুরোধ প্রত্যাখ্যাত হয়েছে",
    body: a.note,
    link: "/staff/requests",
  });
}
