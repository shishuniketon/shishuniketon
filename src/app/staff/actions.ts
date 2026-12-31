"use server";

import ExcelJS from "exceljs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/components/action-form";
import { ADMIN_ROLES, requireRole, STAFF_ROLES, type Session } from "@/lib/auth/session";
import { formatExtension, looksLikeTextSpreadsheet, parseDelimited } from "@/lib/excel/tabular";
import { assignTeacher, createTeacher, provisionGuardianLogin } from "@/lib/services/accounts";
import { logMessage, saveAttendance } from "@/lib/services/attendance";
import { createExam, ensureSession, openMarkCollection } from "@/lib/services/exams";
import { cancelUpload, commitUpload } from "@/lib/services/marks";
import { fileRequest, reviewRequest } from "@/lib/services/requests";
import { resolveMissingAsAbsent, setWithheld } from "@/lib/services/results";
import { createSection, createSubject, deactivateSubject, importStudents, type StudentRow } from "@/lib/services/setup";
import { must, ServiceError } from "@/lib/services/util";
import { approveExam, moveToReview, notifyPendingTeachers, publishExam, reopenSubmission, submitSubject } from "@/lib/services/workflow";
import { supabaseAdmin } from "@/lib/supabase/admin";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => Number(text(f, k));

async function guarded(roles: Parameters<typeof requireRole>[0], fn: (s: Session) => Promise<ActionState>): Promise<ActionState> {
  const s = await requireRole(roles);
  try {
    return await fn(s);
  } catch (e) {
    if (e instanceof ServiceError || e instanceof z.ZodError) {
      return { error: e instanceof z.ZodError ? "ফর্মের তথ্য সঠিক নয়।" : e.message };
    }
    console.error(e);
    return { error: "কিছু একটা ভুল হয়েছে। আবার চেষ্টা করুন।" };
  }
}

// ---------------------------------------------------------------- setup
export async function addSection(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const name = z.string().min(1).max(20).parse(text(f, "name"));
    await createSection(supabaseAdmin(), { classId: z.uuid().parse(text(f, "classId")), name, nameBn: text(f, "nameBn"), createdBy: s.userId });
    revalidatePath("/staff/setup/sections");
    return { ok: "শাখা যোগ হয়েছে।" };
  });
}

export async function addSubject(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const kinds = ["mcq", "cq", "practical", "viva", "total"] as const;
    const components = kinds.filter((k) => text(f, `c_${k}`) !== "").map((k) => ({ kind: k, full: num(f, `c_${k}`) }));
    await createSubject(supabaseAdmin(), {
      classId: z.uuid().parse(text(f, "classId")),
      groupId: text(f, "groupId") || null,
      name: z.string().min(1).max(80).parse(text(f, "name")),
      nameBn: text(f, "nameBn"),
      code: text(f, "code"),
      isOptional: f.get("isOptional") === "on",
      order: Number(text(f, "order") || 0),
      components,
      createdBy: s.userId,
    });
    revalidatePath("/staff/setup/subjects");
    return { ok: "বিষয় যোগ হয়েছে। নম্বর ফাইলে নতুন কলাম স্বয়ংক্রিয়ভাবে যুক্ত হবে।" };
  });
}

export async function deactivateSubjectAction(f: FormData) {
  await requireRole(ADMIN_ROLES);
  await deactivateSubject(supabaseAdmin(), z.uuid().parse(text(f, "subjectId")));
  revalidatePath("/staff/setup/subjects");
}

const HEADERS: Record<string, keyof StudentRow> = {
  roll: "roll", "রোল": "roll",
  name: "name", "নাম": "name",
  "name_bn": "nameBn",
  father: "father", "পিতা": "father", "পিতার নাম": "father",
  mother: "mother", "মাতা": "mother", "মাতার নাম": "mother",
  guardian: "guardianName", "অভিভাবক": "guardianName",
  phone: "phone", mobile: "phone", "মোবাইল": "phone",
  whatsapp: "whatsapp", "হোয়াটসঅ্যাপ": "whatsapp",
  email: "email", "ইমেইল": "email",
  gender: "gender",
};

function extractExcelCellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("").trim();
    if ("result" in v) return extractExcelCellText(v.result as ExcelJS.CellValue);
    if ("text" in v) return String((v as { text?: string }).text ?? "").trim();
  }
  return String(v).trim();
}

export async function importStudentsAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const file = f.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "একটি .xlsx, .csv, বা .tsv ফাইল দিন।" };
    const ext = formatExtension(file.name);
    if (!["xlsx", "csv", "tsv", "txt"].includes(ext) || file.size > 2 * 1024 * 1024) {
      return { error: "শুধু ২ MB এর কম .xlsx, .csv, বা .tsv ফাইল গ্রহণযোগ্য।" };
    }
    const buf = Buffer.from(await file.arrayBuffer());

    let rawRows: (string | null)[][] = [];
    if (ext === "xlsx") {
      if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
        return { error: "সঠিক .xlsx ফাইল নয়।" };
      }
      const wb = new ExcelJS.Workbook();
      try {
        await wb.xlsx.load(buf as unknown as ArrayBuffer);
      } catch {
        return { error: "ফাইলটি পড়া যায়নি।" };
      }
      const ws = wb.worksheets[0];
      if (!ws) return { error: "ফাইলে কোনো শীট পাওয়া যায়নি।" };
      ws.eachRow((row) => {
        const line: (string | null)[] = [];
        for (let c = 1; c <= row.cellCount; c++) {
          const t = extractExcelCellText(row.getCell(c).value);
          line.push(t === "" ? null : t);
        }
        rawRows.push(line);
      });
    } else {
      if (!looksLikeTextSpreadsheet(buf)) {
        return { error: "ফাইলটি সঠিক টেক্সট/CSV ফরম্যাটে নেই।" };
      }
      rawRows = parseDelimited(buf, ext);
    }

    if (rawRows.length === 0) return { error: "ফাইলটি খালি।" };
    const cols = new Map<number, keyof StudentRow>();
    rawRows[0].forEach((val, idx) => {
      const key = HEADERS[String(val ?? "").trim().toLowerCase()];
      if (key) cols.set(idx, key);
    });
    if (![...cols.values()].includes("roll") || ![...cols.values()].includes("name")) {
      return { error: "প্রথম সারিতে অন্তত roll ও name কলাম থাকতে হবে।" };
    }

    const rows: StudentRow[] = [];
    for (let i = 1; i < rawRows.length; i++) {
      const line = rawRows[i];
      const r: Record<string, string | number> = {};
      cols.forEach((key, colIdx) => {
        const t = String(line[colIdx] ?? "").trim();
        r[key] = key === "roll" ? Number(t.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)))) : t;
      });
      if (r.name || r.roll) rows.push(r as unknown as StudentRow);
    }
    if (rows.length > 500) return { error: "একবারে সর্বোচ্চ ৫০০ জন আমদানি করা যাবে।" };
    const db = supabaseAdmin();
    const section = must(await db.from("sections").select("id, class_id").eq("id", z.uuid().parse(text(f, "sectionId"))).single());
    const sessionId = text(f, "sessionId") ? z.uuid().parse(text(f, "sessionId")) : await ensureSession(db, text(f, "sessionName"), s.userId);
    const res = await importStudents(db, {
      sessionId,
      classId: section.class_id,
      sectionId: section.id,
      groupId: text(f, "groupId") || null,
      rows,
      createdBy: s.userId,
    });
    if (!res.ok) return { error: res.errors.slice(0, 15).map((e) => `সারি ${e.row}: ${e.message}`).join("\n") };
    revalidatePath("/staff/setup/students");
    return {
      ok: `${res.created} জন শিক্ষার্থী যোগ হয়েছে।${res.linkedExisting ? ` (${res.linkedExisting}টি ক্ষেত্র একই মোবাইল/অভিভাবকের সাথে অটো-লিংক হয়েছে)` : ""}`,
    };
  });
}

export async function addTeacher(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const t = await createTeacher(supabaseAdmin(), {
      email: z.email().parse(text(f, "email")),
      fullName: z.string().min(2).max(100).parse(text(f, "fullName")),
      phone: text(f, "phone"),
      designation: text(f, "designation"),
      qualification: text(f, "qualification"),
      createdBy: s.userId,
    });
    revalidatePath("/staff/setup/teachers");
    return { ok: `শিক্ষক যোগ হয়েছে।\nঅস্থায়ী পাসওয়ার্ড (একবারই দেখানো হবে): ${t.password}` };
  });
}

export async function assignTeacherAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const db = supabaseAdmin();
    const sessionId = text(f, "sessionId") ? z.uuid().parse(text(f, "sessionId")) : await ensureSession(db, text(f, "sessionName"), s.userId);
    await assignTeacher(db, {
      teacherId: z.uuid().parse(text(f, "teacherId")),
      sessionId,
      classId: z.uuid().parse(text(f, "classId")),
      sectionId: text(f, "sectionId") || null,
      subjectId: text(f, "subjectId") || null,
      isClassTeacher: f.get("isClassTeacher") === "on",
      createdBy: s.userId,
    });
    revalidatePath("/staff/setup/teachers");
    return { ok: "দায়িত্ব দেওয়া হয়েছে।" };
  });
}

export async function guardianLoginAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const r = await provisionGuardianLogin(supabaseAdmin(), z.uuid().parse(text(f, "guardianId")), s.userId);
    return { ok: `লগইন আইডি: ${r.loginId}\nঅস্থায়ী পাসওয়ার্ড (একবারই দেখানো হবে): ${r.password}` };
  });
}

// ---------------------------------------------------------------- exams
export async function createExamAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const db = supabaseAdmin();
    const id = await createExam(db, {
      sessionId: await ensureSession(db, text(f, "sessionName"), s.userId),
      name: z.string().min(2).max(120).parse(text(f, "name")),
      nameBn: text(f, "nameBn"),
      examType: text(f, "examType") || "Custom",
      classIds: f.getAll("classIds").map(String),
      startDate: text(f, "startDate"),
      endDate: text(f, "endDate"),
      defaultPassPercent: num(f, "passPercent"),
      totalFullMarks: text(f, "totalMarks") ? z.coerce.number().int().min(1).max(1000).parse(text(f, "totalMarks")) : null,
      passMode: text(f, "passMode") === "per_component" ? "per_component" : "total",
      allowDecimal: f.get("allowDecimal") === "on",
      weightPercent: text(f, "weight") ? num(f, "weight") : undefined,
      createdBy: s.userId,
    });
    const openedNow = f.get("openImmediately") === "on";
    if (openedNow) {
      await openMarkCollection(db, id);
    }
    revalidatePath("/staff/exams");
    return {
      ok: openedNow
        ? "পরীক্ষা তৈরি হয়েছে এবং নম্বর সংগ্রহ চালু হয়েছে! তালিকার ‘অনলাইন টেবিল’ বোতামে গিয়ে সরাসরি নম্বর বসাতে পারবেন।"
        : `পরীক্ষা তৈরি হয়েছে। (/staff/exams/${id})`,
    };
  });
}

/** Admin adds a year (academic session). It then appears in the public result search. */
export async function addSessionAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const name = text(f, "name").replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
    if (name.length < 1 || name.length > 20) throw new ServiceError("সাল ১ থেকে ২০ অক্ষরের মধ্যে লিখুন।");
    const db = supabaseAdmin();
    const { data: dup } = await db.from("academic_sessions").select("id").eq("name", name).maybeSingle();
    if (dup) throw new ServiceError("এই সাল আগে থেকেই আছে।");
    const makeCurrent = f.get("isCurrent") === "on";
    if (makeCurrent) must(await db.from("academic_sessions").update({ is_current: false }).eq("is_current", true).select("id"));
    must(await db.from("academic_sessions").insert({ name, is_current: makeCurrent, is_active: true, created_by: s.userId }).select("id"));
    revalidatePath("/staff/exams");
    revalidatePath("/results");
    return { ok: `সাল ${name} যোগ হয়েছে।` };
  });
}
export async function examTransition(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  const db = supabaseAdmin();
  const examId = z.uuid().parse(text(f, "examId"));
  const op = text(f, "op");
  const back = `/staff/exams/${examId}`;
  const { redirect } = await import("next/navigation");
  try {
    if (op === "open") await openMarkCollection(db, examId);
    else if (op === "review") {
      const mv = await moveToReview(db, examId);
      if (!mv.ok) {
        const list = mv.pending.slice(0, 4).map((p) => `${p.className} (${p.sectionName}) - ${p.subjectName}`).join(", ");
        throw new ServiceError(`সব বিষয়ের নম্বর এখনো জমা হয়নি (${mv.pending.length}টি বাকি: ${list})`);
      }
    } else if (op === "approve") await approveExam(db, { examId, userId: s.userId, fourthSubject: f.get("fourth") !== "off" });
    else if (op === "publish") await publishExam(db, { examId, userId: s.userId, allowIncomplete: f.get("allowIncomplete") === "on" });
    else if (op === "withhold") await setWithheld(db, { examId, enrollmentId: z.uuid().parse(text(f, "enrollmentId")), withheld: true, userId: s.userId });
    else if (op === "unwithhold") await setWithheld(db, { examId, enrollmentId: z.uuid().parse(text(f, "enrollmentId")), withheld: false, userId: s.userId });
    else if (op === "absent") await resolveMissingAsAbsent(db, { examId, enrollmentId: z.uuid().parse(text(f, "enrollmentId")), userId: s.userId });
    else if (op === "reopen") await reopenSubmission(db, { examId, sectionId: z.uuid().parse(text(f, "sectionId")), subjectId: z.uuid().parse(text(f, "subjectId")), userId: s.userId });
    else if (op === "remind") {
      const n = await notifyPendingTeachers(db, examId);
      revalidatePath(back);
      redirect(`${back}?ok=${encodeURIComponent(n > 0 ? `${n} জন শিক্ষককে রিমাইন্ডার পাঠানো হয়েছে।` : "কোনো বাকি থাকা শিক্ষক পাওয়া যায়নি।")}`);
    }
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e; // preserve Next.js redirect
    redirect(`${back}?error=${encodeURIComponent(e instanceof ServiceError ? e.message : "কাজটি সম্পন্ন করা যায়নি।")}`);
  }
  revalidatePath(back);
  revalidatePath("/results");
  revalidatePath("/portal");
}

// ---------------------------------------------------------------- homepage (CMS)
export async function saveHomeSettings(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const url = (k: string) => {
      const v = text(f, k);
      if (v && !/^(https:\/\/|\/)/.test(v)) throw new ServiceError("ছবির লিংক https:// দিয়ে শুরু হতে হবে।");
      return v || undefined;
    };
    const value = {
      logo: url("logo"),
      facebook: url("facebook"),
      instagram: url("instagram"),
      youtube: url("youtube"),
      mapEmbed: (() => {
        const v = text(f, "mapEmbed");
        if (v && !v.startsWith("https://www.google.com/maps/embed")) throw new ServiceError("মানচিত্রের লিংক https://www.google.com/maps/embed দিয়ে শুরু হতে হবে।");
        return v || undefined;
      })(),
      heroTitle: text(f, "heroTitle") || undefined,
      heroSubtitle: text(f, "heroSubtitle") || undefined,
      heroImage: url("heroImage"),
      headName: text(f, "headName") || undefined,
      headTitle: text(f, "headTitle") || undefined,
      headMessage: text(f, "headMessage") || undefined,
      headPhoto: url("headPhoto"),
      statStudents: text(f, "statStudents") || undefined,
      statFaculty: text(f, "statFaculty") || undefined,
      statPass: text(f, "statPass") || undefined,
      showStats: f.get("showStats") === "on",
      showFaculty: f.get("showFaculty") === "on",
      showGallery: f.get("showGallery") === "on",
      showEvents: f.get("showEvents") === "on",
    };
    const { error } = await supabaseAdmin().from("site_settings").upsert({ key: "home", value, updated_at: new Date().toISOString(), updated_by: s.userId }, { onConflict: "key" });
    if (error) throw new ServiceError(error.message);
    revalidatePath("/");
    return { ok: "হোমপেজ হালনাগাদ হয়েছে।" };
  });
}

// ---------------------------------------------------------------- notices (CMS)
export async function savePageAction(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const slug = z.string().regex(/^[a-z0-9-]+$/).min(1).max(60).parse(text(f, "slug"));
    const { error } = await supabaseAdmin()
      .from("pages")
      .upsert(
        { slug, title: z.string().min(1).max(120).parse(text(f, "title")), body_html: z.string().max(20000).parse(text(f, "body")), status: "published", updated_by: s.userId },
        { onConflict: "slug" },
      );
    if (error) throw new ServiceError(error.message);
    revalidatePath(`/${slug}`);
    revalidatePath(`/p/${slug}`);
    revalidatePath("/staff/cms/pages");
    return { ok: "পৃষ্ঠা প্রকাশিত হয়েছে।" };
  });
}
export async function saveNotice(_p: ActionState, f: FormData) {
  return guarded(ADMIN_ROLES, async (s) => {
    const publish = f.get("publish") === "on";
    const filePath = text(f, "filePath");
    const { error } = await supabaseAdmin()
      .from("notices")
      .insert({
        title: z.string().min(2).max(200).parse(text(f, "title")),
        body: z.string().max(5000).parse(text(f, "body")),
        category: text(f, "category") || "general",
        file_path: filePath || null,
        is_ticker: f.get("ticker") === "on",
        status: publish ? "published" : "draft",
        published_at: publish ? new Date().toISOString() : null,
        created_by: s.userId,
      });
    if (error) throw new ServiceError(error.message);
    revalidatePath("/notices");
    revalidatePath("/");
    revalidatePath("/staff/cms/notices");
    return { ok: publish ? "নোটিশ প্রকাশিত হয়েছে।" : "খসড়া সংরক্ষিত হয়েছে।" };
  });
}

export async function noticeOp(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  const id = z.uuid().parse(text(f, "id"));
  const db = supabaseAdmin();
  const op = text(f, "op");
  if (op === "publish") await db.from("notices").update({ status: "published", published_at: new Date().toISOString(), updated_by: s.userId }).eq("id", id);
  if (op === "unpublish") await db.from("notices").update({ status: "draft", updated_by: s.userId }).eq("id", id);
  if (op === "delete") await db.from("notices").delete().eq("id", id).eq("status", "draft");
  revalidatePath("/notices");
  revalidatePath("/");
  revalidatePath("/staff/cms/notices");
}

// ---------------------------------------------------------------- attendance
export async function saveAttendanceAction(f: FormData) {
  const s = await requireRole(STAFF_ROLES);
  const sectionId = z.uuid().parse(text(f, "sectionId"));
  const date = text(f, "date");
  const { redirect } = await import("next/navigation");
  try {
    await saveAttendance(supabaseAdmin(), {
      userId: s.userId,
      role: s.role,
      sectionId,
      date,
      absent: f.getAll("absent").map(String),
      late: f.getAll("late").map(String),
      leave: f.getAll("leave").map(String),
    });
  } catch (e) {
    redirect(`/staff/attendance?section=${sectionId}&date=${date}&error=${encodeURIComponent(e instanceof ServiceError ? e.message : "Failed")}`);
  }
  revalidatePath("/staff/attendance");
  redirect(`/staff/attendance?section=${sectionId}&date=${date}&saved=1`);
}

export async function markMessageSent(f: FormData) {
  const s = await requireRole(STAFF_ROLES);
  await logMessage(supabaseAdmin(), {
    userId: s.userId,
    studentId: text(f, "studentId") || null,
    guardianId: text(f, "guardianId") || null,
    body: text(f, "body"),
    templateKey: "absent",
    sent: true,
  });
  revalidatePath("/staff/attendance");
}

// ---------------------------------------------------------------- requests and notifications
export async function fileRequestAction(_p: ActionState, f: FormData) {
  return guarded(STAFF_ROLES, async (s) => {
    const type = z.enum(["leave", "mark_correction", "profile_update", "class_subject_change", "other"]).parse(text(f, "type"));
    const correction =
      type === "mark_correction"
        ? {
            examId: z.uuid().parse(text(f, "examId")),
            sectionId: z.uuid().parse(text(f, "sectionId")),
            roll: z.coerce.number().int().min(1).parse(text(f, "roll")),
            subjectId: z.uuid().parse(text(f, "subjectId")),
            kind: z.enum(["mcq", "cq", "practical", "viva", "total"]).parse(text(f, "kind")),
            newMarks: z.coerce.number().min(0).parse(text(f, "newMarks")),
          }
        : undefined;
    await fileRequest(supabaseAdmin(), { userId: s.userId, role: s.role, type, reason: text(f, "reason"), correction, note: text(f, "note") || undefined });
    revalidatePath("/staff/requests");
    return { ok: "অনুরোধ পাঠানো হয়েছে।" };
  });
}

export async function reviewRequestAction(f: FormData) {
  const s = await requireRole(ADMIN_ROLES);
  try {
    await reviewRequest(supabaseAdmin(), { id: z.uuid().parse(text(f, "id")), adminId: s.userId, approve: text(f, "decision") === "approve", note: text(f, "note") || undefined });
  } catch (e) {
    const { redirect } = await import("next/navigation");
    redirect(`/staff/requests?error=${encodeURIComponent(e instanceof ServiceError ? e.message : "Failed")}`);
  }
  revalidatePath("/staff/requests");
}

export async function markNotificationsRead() {
  const s = await requireRole(STAFF_ROLES);
  await supabaseAdmin().from("notifications").update({ is_read: true }).eq("user_id", s.userId).eq("is_read", false);
  revalidatePath("/staff/notifications");
}

// ---------------------------------------------------------------- marks
export async function submitSubjectAction(_p: ActionState, f: FormData) {
  return guarded(STAFF_ROLES, async (s) => {
    const db = supabaseAdmin();
    const examId = z.uuid().parse(text(f, "examId"));
    const sectionId = z.uuid().parse(text(f, "sectionId"));
    const subjectId = z.uuid().parse(text(f, "subjectId"));
    await assertMayEnter(s, sectionId, subjectId);
    const r = await submitSubject(db, { examId, sectionId, subjectId, userId: s.userId });
    revalidatePath(`/staff/exams/${examId}/entry`);
    if (!r.ok) return { error: `এই শিক্ষার্থীদের নম্বর দেওয়া হয়নি: ${r.notEntered.map((n) => `${n.roll} ${n.name}`).join(", ")}` };
    return { ok: "জমা দেওয়া হয়েছে।" };
  });
}

async function assertMayEnter(s: Session, sectionId: string, subjectId: string) {
  if (s.role === "admin" || s.role === "super_admin") return;
  const { allowedSubjects } = await import("@/lib/services/marks");
  const db = supabaseAdmin();
  const sec = must(await db.from("sections").select("class_id").eq("id", sectionId).single());
  const allowed = await allowedSubjects(db, { userId: s.userId, role: s.role, classId: sec.class_id, sectionId });
  if (allowed && !allowed.includes(subjectId)) throw new ServiceError("You are not authorized to enter marks for this subject");
}

async function assertUploadAccess(s: Session, uploadId: string) {
  const u = must(await supabaseAdmin().from("mark_uploads").select("uploaded_by").eq("id", uploadId).single());
  if (u.uploaded_by !== s.userId && s.role !== "admin" && s.role !== "super_admin") throw new ServiceError("This upload belongs to someone else");
}

export async function commitUploadAction(uploadId: string, keepMissing: boolean): Promise<ActionState> {
  return guarded(STAFF_ROLES, async (s) => {
    z.uuid().parse(uploadId);
    await assertUploadAccess(s, uploadId);
    const r = await commitUpload(supabaseAdmin(), { uploadId, keepMissing, userId: s.userId, role: s.role });
    revalidatePath("/staff/exams");
    revalidatePath("/results");
    revalidatePath("/portal");
    return { ok: r.alreadyCommitted ? "এই ফাইল আগেই সংরক্ষিত হয়েছে।" : `${r.saved}টি নম্বর সংরক্ষিত হয়েছে।` };
  });
}

export async function cancelUploadAction(uploadId: string): Promise<ActionState> {
  return guarded(STAFF_ROLES, async (s) => {
    z.uuid().parse(uploadId);
    await assertUploadAccess(s, uploadId);
    await cancelUpload(supabaseAdmin(), uploadId);
    return { ok: "কিছুই সংরক্ষিত হয়নি। ফাইল ঠিক করে আবার আপলোড করুন।" };
  });
}
