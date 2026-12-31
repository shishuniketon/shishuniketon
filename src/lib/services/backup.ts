import ExcelJS from "exceljs";
import { serializeDelimited } from "@/lib/excel/tabular";
import type { Db } from "./util";

export type BackupDataset = "students" | "teachers" | "results" | "ledger";

const TABLES = [
  "academic_sessions",
  "classes",
  "sections",
  "groups",
  "subjects",
  "subject_components",
  "students",
  "guardians",
  "student_guardians",
  "enrollments",
  "teachers",
  "teacher_assignments",
  "grade_scales",
  "grade_scale_items",
  "exams",
  "exam_classes",
  "exam_subjects",
  "exam_components",
  "subject_submissions",
  "mark_entries",
  "results",
  "result_subjects",
  "change_requests",
  "notices",
  "events",
  "gallery_items",
  "pages",
  "footer_items",
  "site_settings",
  "system_settings",
  "routines",
  "holidays",
  "admission_cycles",
  "admission_applications",
  "fee_structures",
  "waivers",
  "fee_invoices",
  "payments",
  "ledger_entries",
  "salary_payments",
  "message_templates",
] as const;

export async function exportFullJsonBackup(db: Db) {
  const dump: Record<string, unknown[]> = {};
  const skipped: string[] = [];
  for (const t of TABLES) {
    try {
      const { data, error } = await db.from(t).select("*").limit(5000);
      if (error) skipped.push(t);
      else dump[t] = data ?? [];
    } catch {
      skipped.push(t);
    }
  }
  return {
    exportedAt: new Date().toISOString(),
    app: "Taragonj Shishu Niketon",
    skippedTables: skipped,
    data: dump,
  };
}

export async function fetchBackupSheetData(db: Db, dataset: BackupDataset): Promise<{ sheetName: string; rows: (string | number)[][] } | null> {
  if (dataset === "students") {
    const rows: (string | number)[][] = [["আইডি", "নাম", "বাংলা নাম", "শ্রেণি", "শাখা", "রোল", "পিতা", "মাতা", "অভিভাবক মোবাইল"]];
    const { data: enr } = await db
      .from("enrollments")
      .select("roll, classes ( name_bn, name ), sections ( name_bn, name ), students ( student_code, name, name_bn, father_name, mother_name, student_guardians ( guardians ( phone ) ) )")
      .eq("is_active", true)
      .order("roll")
      .limit(5000);
    for (const r of (enr ?? []) as unknown as {
      roll: number;
      classes: { name: string; name_bn: string | null } | null;
      sections: { name: string; name_bn: string | null } | null;
      students: { student_code: string; name: string; name_bn: string | null; father_name: string | null; mother_name: string | null; student_guardians: { guardians: { phone: string | null } | null }[] } | null;
    }[]) {
      rows.push([
        r.students?.student_code ?? "",
        r.students?.name ?? "",
        r.students?.name_bn ?? "",
        r.classes?.name_bn || r.classes?.name || "",
        r.sections?.name_bn || r.sections?.name || "",
        r.roll,
        r.students?.father_name ?? "",
        r.students?.mother_name ?? "",
        r.students?.student_guardians?.[0]?.guardians?.phone ?? "",
      ]);
    }
    return { sheetName: "শিক্ষার্থী", rows };
  }

  if (dataset === "teachers") {
    const rows: (string | number)[][] = [["নাম", "ইমেইল", "মোবাইল", "পদবি", "যোগ্যতা"]];
    const { data: teachers } = await db.from("teachers").select("designation, qualification, profiles ( full_name, email, phone )").eq("is_active", true);
    for (const t of (teachers ?? []) as unknown as { designation: string | null; qualification: string | null; profiles: { full_name: string; email: string | null; phone: string | null } | null }[]) {
      rows.push([t.profiles?.full_name ?? "", t.profiles?.email ?? "", t.profiles?.phone ?? "", t.designation ?? "", t.qualification ?? ""]);
    }
    return { sheetName: "শিক্ষক", rows };
  }

  if (dataset === "results") {
    const rows: (string | number)[][] = [["পরীক্ষা", "রোল", "নাম", "মোট নম্বর", "শতকরা", "জিপিএ", "গ্রেড", "অবস্থা"]];
    const { data: res } = await db
      .from("results")
      .select("total_marks, percent, gpa, grade, status, exams ( name_bn, name ), enrollments ( roll, students ( name_bn, name ) )")
      .limit(5000);
    for (const x of (res ?? []) as unknown as {
      total_marks: number | null;
      percent: number | null;
      gpa: number | null;
      grade: string | null;
      status: string;
      exams: { name: string; name_bn: string | null } | null;
      enrollments: { roll: number; students: { name: string; name_bn: string | null } | null } | null;
    }[]) {
      rows.push([
        x.exams?.name_bn || x.exams?.name || "",
        x.enrollments?.roll ?? "",
        x.enrollments?.students?.name_bn || x.enrollments?.students?.name || "",
        x.total_marks ?? "",
        x.percent ?? "",
        x.gpa ?? "",
        x.grade ?? "",
        x.status,
      ]);
    }
    return { sheetName: "ফলাফল", rows };
  }

  try {
    const { data: led } = await db.from("ledger_entries").select("on_date, kind, category, description, amount").order("on_date", { ascending: false }).limit(5000);
    if (!led) return null;
    const rows: (string | number)[][] = [
      ["তারিখ", "ধরন", "খাত", "বিবরণ", "টাকা"],
      ...led.map((l) => [l.on_date, l.kind === "income" ? "আয়" : "ব্যয়", l.category, l.description ?? "", l.amount]),
    ];
    return { sheetName: "আয়-ব্যয়", rows };
  } catch {
    return null;
  }
}

export async function exportDelimitedTable(db: Db, dataset: BackupDataset, format: "csv" | "tsv"): Promise<Buffer> {
  const sheet = await fetchBackupSheetData(db, dataset);
  return serializeDelimited(sheet?.rows ?? [], format === "tsv" ? "\t" : ",");
}

export async function exportExcelSummary(db: Db): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Taragonj Shishu Niketon SMS";

  for (const dataset of ["students", "teachers", "results", "ledger"] as BackupDataset[]) {
    const data = await fetchBackupSheetData(db, dataset);
    if (!data) continue;
    const ws = wb.addWorksheet(data.sheetName);
    for (const row of data.rows) ws.addRow(row);
    ws.getRow(1).font = { bold: true };
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}
