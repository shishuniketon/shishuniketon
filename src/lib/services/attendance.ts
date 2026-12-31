import { normalizeBdPhone, renderTemplate, whatsappLink } from "@/lib/messaging/whatsapp";
import { chunk, must, ServiceError, type Db } from "./util";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Admins may take attendance for any section. Teachers only for classes they are assigned to. */
export async function mayManageSection(db: Db, a: { userId: string; role: string; sectionId: string }): Promise<boolean> {
  if (a.role === "admin" || a.role === "super_admin") return true;
  const sec = must(await db.from("sections").select("class_id").eq("id", a.sectionId).single());
  const rows = must(
    await db.from("teacher_assignments").select("section_id, teachers!inner ( profile_id )").eq("class_id", sec.class_id).eq("teachers.profile_id", a.userId),
  ) as { section_id: string | null }[];
  return rows.some((r) => r.section_id === null || r.section_id === a.sectionId);
}

export async function sectionsFor(db: Db, a: { userId: string; role: string }) {
  const all = must(await db.from("sections").select("id, name, name_bn, class_id, classes ( name, name_bn )").eq("is_active", true).order("class_id").order("name")) as unknown as {
    id: string; name: string; name_bn: string | null; class_id: string; classes: { name: string; name_bn: string | null };
  }[];
  if (a.role === "admin" || a.role === "super_admin") return all;
  const mine = [];
  for (const s of all) if (await mayManageSection(db, { ...a, sectionId: s.id })) mine.push(s);
  return mine;
}

export async function rosterFor(db: Db, sectionId: string) {
  const session = must(await db.from("academic_sessions").select("id").eq("is_current", true).maybeSingle());
  if (!session) throw new ServiceError("No current academic session is set");
  const rows = must(
    await db.from("enrollments").select("id, roll, students ( name, name_bn )").eq("session_id", session.id).eq("section_id", sectionId).eq("is_active", true).order("roll"),
  ) as unknown as { id: string; roll: number; students: { name: string; name_bn: string | null } }[];
  return rows.map((r) => ({ enrollmentId: r.id, roll: r.roll, name: r.students.name_bn || r.students.name }));
}

/** Everyone defaults to present. The teacher only lists who was absent or late. */
export async function saveAttendance(db: Db, a: { userId: string; role: string; sectionId: string; date: string; absent: string[]; late: string[]; leave?: string[] }) {
  if (!DATE.test(a.date) || a.date > new Date().toISOString().slice(0, 10)) throw new ServiceError("Choose today or an earlier date");
  if (!(await mayManageSection(db, a))) throw new ServiceError("You are not assigned to this class");
  const roster = await rosterFor(db, a.sectionId);
  const valid = new Set(roster.map((r) => r.enrollmentId));
  const status = new Map<string, string>();
  for (const id of a.late) status.set(id, "late");
  for (const id of a.leave ?? []) status.set(id, "leave");
  for (const id of a.absent) status.set(id, "absent");
  for (const id of status.keys()) if (!valid.has(id)) throw new ServiceError("A student in the form does not belong to this section");

  const rows = roster.map((r) => ({ enrollment_id: r.enrollmentId, on_date: a.date, status: status.get(r.enrollmentId) ?? "present", marked_by: a.userId, created_by: a.userId, updated_by: a.userId }));
  for (const part of chunk(rows, 500)) must(await db.from("attendance").upsert(part, { onConflict: "enrollment_id,on_date" }).select("id"));
  return { saved: rows.length, absent: a.absent.length };
}

export async function existingAttendance(db: Db, sectionId: string, date: string) {
  const roster = await rosterFor(db, sectionId);
  if (roster.length === 0) return new Map<string, string>();
  const rows = must(await db.from("attendance").select("enrollment_id, status").eq("on_date", date).in("enrollment_id", roster.map((r) => r.enrollmentId))) as { enrollment_id: string; status: string }[];
  return new Map(rows.map((r) => [r.enrollment_id, r.status]));
}

export const DEFAULT_ABSENT_TEMPLATE = "আসসালামু আলাইকুম। আজ {student_name} (শ্রেণি {class}, রোল {roll}) বিদ্যালয়ে অনুপস্থিত ছিল।";

/** One ready-to-send WhatsApp link per absent student. The teacher presses Send in WhatsApp. */
export async function absentMessages(db: Db, a: { sectionId: string; date: string }) {
  const sec = must(await db.from("sections").select("classes ( name, name_bn )").eq("id", a.sectionId).single()) as unknown as { classes: { name: string; name_bn: string | null } };
  const className = sec.classes.name_bn || sec.classes.name;
  const tpl = must(await db.from("message_templates").select("body").eq("key", "absent").eq("is_active", true).maybeSingle());
  const body = tpl?.body ?? DEFAULT_ABSENT_TEMPLATE;
  const roster = await rosterFor(db, a.sectionId);
  const att = await existingAttendance(db, a.sectionId, a.date);
  const absent = roster.filter((r) => att.get(r.enrollmentId) === "absent");
  if (absent.length === 0) return [];

  const links = must(
    await db.from("enrollments").select("id, student_id, students ( student_guardians ( guardians ( id, whatsapp, phone ) ) )").in("id", absent.map((x) => x.enrollmentId)),
  ) as unknown as { id: string; student_id: string; students: { student_guardians: { guardians: { id: string; whatsapp: string | null; phone: string | null } }[] } }[];

  return absent.map((r) => {
    const l = links.find((x) => x.id === r.enrollmentId);
    const g = l?.students.student_guardians.map((x) => x.guardians).find((x) => normalizeBdPhone(x.whatsapp ?? x.phone));
    const text = renderTemplate(body, { student_name: r.name, class: className, roll: r.roll });
    return { enrollmentId: r.enrollmentId, studentId: l?.student_id ?? null, guardianId: g?.id ?? null, roll: r.roll, name: r.name, text, link: g ? whatsappLink(g.whatsapp ?? g.phone, text) : null };
  });
}

/** Records that a teacher sent (or prepared) a message. WhatsApp does not report delivery, so this is manual. */
export async function logMessage(db: Db, a: { userId: string; studentId: string | null; guardianId: string | null; body: string; templateKey: string; sent: boolean }) {
  must(
    await db
      .from("message_log")
      .insert({ channel: "whatsapp", template_key: a.templateKey, student_id: a.studentId, guardian_id: a.guardianId, body: a.body, status: a.sent ? "sent" : "prepared", sent_by: a.userId, sent_at: a.sent ? new Date().toISOString() : null })
      .select("id"),
  );
}
