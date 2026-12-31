import { normalizeBdPhone } from "@/lib/messaging/whatsapp";
import { must, type Db } from "./util";

export interface GuardianRow {
  id: string;
  profile_id: string | null;
  name: string;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  created_at?: string;
}

export interface GuardianChildEnrollment {
  enrollmentId: string;
  sessionId: string;
  sessionName: string;
  isCurrent: boolean;
  className: string;
  sectionName: string;
  roll: number;
}

export interface GuardianYearDue {
  sessionName: string;
  dueAmount: number;
  unpaidCount: number;
  titles: string[];
}

export interface GuardianChildSummary {
  studentId: string;
  studentCode: string;
  name: string;
  nameBn: string | null;
  fatherName: string | null;
  isActive: boolean;
  enrollments: GuardianChildEnrollment[];
  current: GuardianChildEnrollment | null;
  totalDue: number;
  dueByYear: GuardianYearDue[];
}

export interface GuardianSearchResult {
  id: string;
  name: string;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  hasLogin: boolean;
  children: GuardianChildSummary[];
}

const bnToAscii = (s: string) => s.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));

/** Generates common stored phone string representations so 017..., +88017..., 88017... and Bangla digits all match. */
export function phoneVariants(raw?: string | null): string[] {
  const trimmed = raw?.trim();
  if (!trimmed) return [];
  const ascii = bnToAscii(trimmed);
  const digits = ascii.replace(/[^\d]/g, "");
  const out = new Set<string>([trimmed, ascii]);
  if (digits) out.add(digits);
  const bd = normalizeBdPhone(trimmed);
  if (bd) {
    const local = `0${bd.slice(3)}`;
    out.add(bd);
    out.add(`+${bd}`);
    out.add(local);
  }
  return [...out].filter(Boolean);
}

function samePhone(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const na = normalizeBdPhone(a);
  const nb = normalizeBdPhone(b);
  if (na && nb) return na === nb;
  return bnToAscii(a).replace(/[^\d]/g, "") === bnToAscii(b).replace(/[^\d]/g, "");
}

function pickBestGuardian(rows: GuardianRow[]): GuardianRow {
  return [...rows].sort((a, b) => {
    if (!!a.profile_id !== !!b.profile_id) return a.profile_id ? -1 : 1;
    return (a.created_at ?? "").localeCompare(b.created_at ?? "");
  })[0];
}

/** Finds an existing guardian by explicit id, normalized phone/WhatsApp, or email. */
export async function findMatchingGuardian(
  db: Db,
  a: { existingGuardianId?: string | null; phone?: string | null; whatsapp?: string | null; email?: string | null },
): Promise<GuardianRow | null> {
  if (a.existingGuardianId) {
    const { data } = await db
      .from("guardians")
      .select("id, profile_id, name, phone, whatsapp, email, created_at")
      .eq("id", a.existingGuardianId)
      .maybeSingle();
    if (data) return data as GuardianRow;
  }

  const variants = [...new Set([...phoneVariants(a.phone), ...phoneVariants(a.whatsapp)])];
  if (variants.length > 0) {
    const { data: exact } = await db
      .from("guardians")
      .select("id, profile_id, name, phone, whatsapp, email, created_at")
      .in("phone", variants)
      .eq("is_active", true)
      .limit(10);
    if (exact && exact.length > 0) return pickBestGuardian(exact as GuardianRow[]);

    const bd = normalizeBdPhone(a.phone) ?? normalizeBdPhone(a.whatsapp);
    if (bd) {
      const tail = bd.slice(-8);
      const { data: fuzzy } = await db
        .from("guardians")
        .select("id, profile_id, name, phone, whatsapp, email, created_at")
        .ilike("phone", `%${tail}`)
        .eq("is_active", true)
        .limit(15);
      const matched = ((fuzzy ?? []) as GuardianRow[]).filter((g) => samePhone(g.phone, bd) || samePhone(g.whatsapp, bd));
      if (matched.length > 0) return pickBestGuardian(matched);
    }
  }

  const email = a.email?.trim().toLowerCase();
  if (email) {
    const { data: byEmail } = await db
      .from("guardians")
      .select("id, profile_id, name, phone, whatsapp, email, created_at")
      .ilike("email", email)
      .eq("is_active", true)
      .limit(10);
    if (byEmail && byEmail.length > 0) return pickBestGuardian(byEmail as GuardianRow[]);
  }

  return null;
}

/** Reuses a matching existing guardian (preserving login profile_id) or inserts a new row. */
export async function linkOrCreateGuardian(
  db: Db,
  a: {
    existingGuardianId?: string | null;
    linkToExisting?: boolean;
    name: string;
    phone?: string | null;
    whatsapp?: string | null;
    email?: string | null;
    createdBy?: string | null;
  },
) {
  const existing =
    a.linkToExisting === false && !a.existingGuardianId
      ? null
      : await findMatchingGuardian(db, {
          existingGuardianId: a.existingGuardianId,
          phone: a.phone,
          whatsapp: a.whatsapp,
          email: a.email,
        });

  if (existing) {
    const patch: Record<string, unknown> = {};
    if ((!existing.name || existing.name === "অভিভাবক") && a.name.trim() && a.name.trim() !== "অভিভাবক") {
      patch.name = a.name.trim();
    }
    if (!existing.phone && a.phone?.trim()) patch.phone = a.phone.trim();
    if (!existing.whatsapp && (a.whatsapp?.trim() || a.phone?.trim())) patch.whatsapp = a.whatsapp?.trim() || a.phone?.trim();
    if (!existing.email && a.email?.trim()) patch.email = a.email.trim();
    if (Object.keys(patch).length > 0) {
      patch.updated_by = a.createdBy ?? null;
      await db.from("guardians").update(patch).eq("id", existing.id);
    }
    return {
      guardianId: existing.id,
      guardianName: (patch.name as string | undefined) ?? existing.name,
      linkedExisting: true,
      hasLogin: !!existing.profile_id,
    };
  }

  const g = must(
    await db
      .from("guardians")
      .insert({
        name: a.name.trim() || "অভিভাবক",
        phone: a.phone?.trim() || null,
        whatsapp: a.whatsapp?.trim() || a.phone?.trim() || null,
        email: a.email?.trim() || null,
        created_by: a.createdBy ?? null,
      })
      .select("id, name")
      .single(),
  ) as { id: string; name: string };

  return { guardianId: g.id, guardianName: g.name, linkedExisting: false, hasLogin: false };
}

export async function linkStudentGuardian(db: Db, studentId: string, guardianId: string, relation = "guardian") {
  await db.from("student_guardians").upsert({ student_id: studentId, guardian_id: guardianId, relation }, { onConflict: "student_id,guardian_id", ignoreDuplicates: true });
}

/** Switches/adds a student's link to targetGuardianId and removes any orphaned unlinked single-student guardian row. */
export async function assignStudentGuardian(db: Db, studentId: string, targetGuardianId: string) {
  const { data: currentLinks } = await db.from("student_guardians").select("guardian_id").eq("student_id", studentId);
  const oldIds = (currentLinks ?? []).map((x) => x.guardian_id as string).filter((id) => id !== targetGuardianId);

  await linkStudentGuardian(db, studentId, targetGuardianId);

  for (const oldId of oldIds) {
    await db.from("student_guardians").delete().eq("student_id", studentId).eq("guardian_id", oldId);
    const [{ count }, { data: og }] = await Promise.all([
      db.from("student_guardians").select("student_id", { count: "exact", head: true }).eq("guardian_id", oldId),
      db.from("guardians").select("id, profile_id").eq("id", oldId).maybeSingle(),
    ]);
    if ((count ?? 0) === 0 && og && !og.profile_id) {
      await db.from("guardians").delete().eq("id", oldId);
    }
  }
}

/** Builds complete per-guardian child lists including class, section, roll, academic year & year-wise fee dues. */
export async function getGuardianChildMap(db: Db, guardianIds: string[]): Promise<Map<string, GuardianChildSummary[]>> {
  const map = new Map<string, GuardianChildSummary[]>();
  if (guardianIds.length === 0) return map;

  const { data: sgRows } = await db
    .from("student_guardians")
    .select("guardian_id, students!inner ( id, student_code, name, name_bn, father_name, is_active )")
    .in("guardian_id", guardianIds);

  type SgRow = {
    guardian_id: string;
    students: { id: string; student_code: string; name: string; name_bn: string | null; father_name: string | null; is_active: boolean };
  };
  const links = (sgRows ?? []) as unknown as SgRow[];
  const studentIds = [...new Set(links.map((l) => l.students.id))];
  if (studentIds.length === 0) return map;

  const { data: enrRows } = await db
    .from("enrollments")
    .select("id, student_id, roll, is_active, session_id, academic_sessions ( id, name, is_current ), classes ( name, name_bn ), sections ( name, name_bn )")
    .in("student_id", studentIds)
    .order("roll");

  type EnrRow = {
    id: string;
    student_id: string;
    roll: number;
    is_active: boolean;
    session_id: string;
    academic_sessions: { id: string; name: string; is_current: boolean } | null;
    classes: { name: string; name_bn: string | null } | null;
    sections: { name: string; name_bn: string | null } | null;
  };
  const enrollments = (enrRows ?? []) as unknown as EnrRow[];
  const enrollmentIds = enrollments.map((e) => e.id);

  type InvRow = {
    enrollment_id: string;
    title: string;
    amount: number;
    discount: number;
    status: string;
    payments: { amount: number }[] | null;
  };
  let invoices: InvRow[] = [];
  if (enrollmentIds.length > 0) {
    try {
      const { data: invData, error: invErr } = await db
        .from("fee_invoices")
        .select("enrollment_id, title, amount, discount, status, payments ( amount )")
        .in("enrollment_id", enrollmentIds)
        .neq("status", "cancelled");
      if (!invErr && invData) invoices = invData as unknown as InvRow[];
    } catch {
      invoices = [];
    }
  }

  const enrByStudent = new Map<string, GuardianChildEnrollment[]>();
  const enrSession = new Map<string, string>();
  for (const e of enrollments) {
    const sessName = e.academic_sessions?.name ?? "—";
    enrSession.set(e.id, sessName);
    const list = enrByStudent.get(e.student_id) ?? [];
    list.push({
      enrollmentId: e.id,
      sessionId: e.session_id,
      sessionName: sessName,
      isCurrent: !!e.academic_sessions?.is_current,
      className: e.classes?.name_bn || e.classes?.name || "—",
      sectionName: e.sections?.name_bn || e.sections?.name || "—",
      roll: e.roll,
    });
    enrByStudent.set(e.student_id, list);
  }

  const duesByStudent = new Map<string, Map<string, GuardianYearDue>>();
  const studentByEnr = new Map(enrollments.map((e) => [e.id, e.student_id]));
  for (const inv of invoices) {
    if (inv.status === "paid") continue;
    const paid = (inv.payments ?? []).reduce((s, p) => s + Number(p.amount || 0), 0);
    const due = Math.max(0, Number(inv.amount || 0) - Number(inv.discount || 0) - paid);
    if (due <= 0) continue;
    const sid = studentByEnr.get(inv.enrollment_id);
    if (!sid) continue;
    const year = enrSession.get(inv.enrollment_id) ?? "—";
    const byYear = duesByStudent.get(sid) ?? new Map<string, GuardianYearDue>();
    const cur = byYear.get(year) ?? { sessionName: year, dueAmount: 0, unpaidCount: 0, titles: [] };
    cur.dueAmount += due;
    cur.unpaidCount += 1;
    if (!cur.titles.includes(inv.title)) cur.titles.push(inv.title);
    byYear.set(year, cur);
    duesByStudent.set(sid, byYear);
  }

  for (const l of links) {
    const stu = l.students;
    const enrs = (enrByStudent.get(stu.id) ?? []).sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.sessionName.localeCompare(a.sessionName));
    const dueYears = [...(duesByStudent.get(stu.id)?.values() ?? [])].sort((a, b) => a.sessionName.localeCompare(b.sessionName));
    const totalDue = dueYears.reduce((s, y) => s + y.dueAmount, 0);

    const list = map.get(l.guardian_id) ?? [];
    if (!list.some((x) => x.studentId === stu.id)) {
      list.push({
        studentId: stu.id,
        studentCode: stu.student_code,
        name: stu.name,
        nameBn: stu.name_bn,
        fatherName: stu.father_name,
        isActive: stu.is_active,
        enrollments: enrs,
        current: enrs[0] ?? null,
        totalDue,
        dueByYear: dueYears,
      });
    }
    map.set(l.guardian_id, list);
  }

  return map;
}

/** Searches guardians by phone variants and/or query text (name or phone) with linked children & year dues. */
export async function searchExistingGuardians(db: Db, a: { phone?: string; q?: string }): Promise<GuardianSearchResult[]> {
  const candidates = new Map<string, GuardianRow>();
  const phone = a.phone?.trim();
  const q = a.q?.trim();

  if (phone) {
    const variants = phoneVariants(phone);
    if (variants.length) {
      const { data } = await db
        .from("guardians")
        .select("id, profile_id, name, phone, whatsapp, email, created_at")
        .in("phone", variants)
        .eq("is_active", true)
        .limit(10);
      for (const r of (data ?? []) as GuardianRow[]) candidates.set(r.id, r);
    }
    const bd = normalizeBdPhone(phone);
    if (bd) {
      const { data } = await db
        .from("guardians")
        .select("id, profile_id, name, phone, whatsapp, email, created_at")
        .ilike("phone", `%${bd.slice(-8)}`)
        .eq("is_active", true)
        .limit(10);
      for (const r of (data ?? []) as GuardianRow[]) {
        if (samePhone(r.phone, bd) || samePhone(r.whatsapp, bd)) candidates.set(r.id, r);
      }
    }
  }

  if (q && q.length >= 2) {
    const variants = phoneVariants(q);
    const orParts = [`name.ilike.%${q}%`, `phone.ilike.%${bnToAscii(q)}%`, ...variants.map((v) => `phone.eq.${v}`)];
    const { data } = await db
      .from("guardians")
      .select("id, profile_id, name, phone, whatsapp, email, created_at")
      .or(orParts.join(","))
      .eq("is_active", true)
      .limit(12);
    for (const r of (data ?? []) as GuardianRow[]) candidates.set(r.id, r);
  }

  const rows = [...candidates.values()].sort((a, b) => Number(!!b.profile_id) - Number(!!a.profile_id));
  if (rows.length === 0) return [];
  const childMap = await getGuardianChildMap(db, rows.map((r) => r.id));

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone,
    whatsapp: r.whatsapp,
    email: r.email,
    hasLogin: !!r.profile_id,
    children: childMap.get(r.id) ?? [],
  }));
}

/** Counts duplicate guardian groups that share a normalized phone number (so UI can offer 1-click merge). */
export async function findDuplicateGuardianGroups(db: Db, onlyGuardianIds?: string[]): Promise<{ phone: string; guardians: GuardianRow[] }[]> {
  let q = db
    .from("guardians")
    .select("id, profile_id, name, phone, whatsapp, email, created_at")
    .eq("is_active", true)
    .not("phone", "is", null)
    .order("created_at");
  if (onlyGuardianIds && onlyGuardianIds.length > 0) q = q.in("id", onlyGuardianIds);
  const { data } = await q;

  const groups = new Map<string, GuardianRow[]>();
  for (const r of (data ?? []) as GuardianRow[]) {
    const norm = normalizeBdPhone(r.phone) ?? (r.phone ? bnToAscii(r.phone).replace(/[^\d]/g, "") : "");
    if (!norm) continue;
    const arr = groups.get(norm) ?? [];
    arr.push(r);
    groups.set(norm, arr);
  }
  return [...groups.entries()].filter(([, list]) => list.length > 1).map(([phone, guardians]) => ({ phone, guardians }));
}

/** Merges duplicate guardian rows sharing the same normalized mobile number onto one primary guardian record. */
export async function mergeDuplicateGuardians(db: Db, updatedBy?: string, onlyGuardianIds?: string[]) {
  const dupGroups = await findDuplicateGuardianGroups(db, onlyGuardianIds);
  let mergedGroups = 0;
  let movedLinks = 0;
  let removedRows = 0;

  for (const grp of dupGroups) {
    const sorted = [...grp.guardians].sort((a, b) => Number(!!b.profile_id) - Number(!!a.profile_id) || (a.created_at ?? "").localeCompare(b.created_at ?? ""));
    const primary = sorted[0];
    const others = sorted.slice(1);
    let touchedGroup = false;

    for (const dup of others) {
      // Never delete a guardian row that holds a distinct active auth profile_id without manual intervention
      if (dup.profile_id && primary.profile_id && dup.profile_id !== primary.profile_id) continue;

      const { data: links } = await db.from("student_guardians").select("student_id, relation").eq("guardian_id", dup.id);
      for (const l of links ?? []) {
        await linkStudentGuardian(db, l.student_id as string, primary.id, (l.relation as string | null) ?? "guardian");
        await db.from("student_guardians").delete().eq("student_id", l.student_id).eq("guardian_id", dup.id);
        movedLinks++;
      }

      const patch: Record<string, unknown> = {};
      if (!primary.whatsapp && dup.whatsapp) patch.whatsapp = dup.whatsapp;
      if (!primary.email && dup.email) patch.email = dup.email;
      if (!primary.profile_id && dup.profile_id) {
        await db.from("guardians").update({ profile_id: null }).eq("id", dup.id);
        patch.profile_id = dup.profile_id;
        primary.profile_id = dup.profile_id;
      }
      if (Object.keys(patch).length > 0) {
        patch.updated_by = updatedBy ?? null;
        await db.from("guardians").update(patch).eq("id", primary.id);
      }
      await db.from("guardians").delete().eq("id", dup.id);
      removedRows++;
      touchedGroup = true;
    }
    if (touchedGroup) mergedGroups++;
  }

  return { mergedGroups, movedLinks, removedRows };
}
