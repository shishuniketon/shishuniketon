import { createHash, randomUUID } from "node:crypto";
import ExcelJS from "exceljs";
import { safeCellText, serializeDelimited, type SpreadsheetFormat } from "./tabular";
import {
  FIXED_COLS,
  HEADER_ROWS,
  SHEET_HELP,
  SHEET_MARKS,
  SHEET_META,
  type RosterRow,
  type TemplateInput,
  type TemplateMeta,
} from "./types";

export const safeText = safeCellText;

export function rosterHash(roster: RosterRow[]): string {
  const s = roster.map((r) => `${r.roll}|${r.studentCode}|${r.name}`).join("\n");
  return createHash("sha256").update(s).digest("hex");
}

export function colLetter(n: number): string {
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

const KIND_LABEL: Record<string, string> = {
  mcq: "MCQ",
  cq: "CQ",
  practical: "ব্যবহারিক",
  viva: "মৌখিক",
  total: "মোট",
};

const HELP_LINES = [
  "নম্বর ফাইল পূরণের নিয়ম",
  "১. শুধু হলুদ ঘরে নম্বর লিখুন। অন্য কোনো ঘর, কলাম বা সারি পরিবর্তন করবেন না।",
  "২. নম্বর সংখ্যায় লিখুন। পূর্ণমান থেকে বেশি বা ০ এর কম লেখা যাবে না।",
  "৩. পরীক্ষার্থী অনুপস্থিত হলে ঘরে A অথবা অনুপস্থিত লিখুন।",
  "৪. শূন্য পেলে ০ লিখুন। ঘর ফাঁকা রাখলে সেটি 'নম্বর দেওয়া হয়নি' ধরা হবে।",
  "৫. শিক্ষার্থীর তালিকা (রোল, নাম) পরিবর্তন বা নতুন সারি যোগ করবেন না।",
  "৬. পূরণ শেষে ফাইলটি .xlsx, .csv অথবা .tsv হিসেবে সংরক্ষণ করে সিস্টেমে আপলোড করুন।",
];

function buildPlan(input: TemplateInput) {
  const columns: TemplateMeta["columns"] = [];
  const subjectTotals: { col: number; from: number; to: number; name: string; full: number }[] = [];
  let col = FIXED_COLS + 1;
  const bySubject = new Map<string, typeof input.components>();
  for (const c of input.components) {
    bySubject.set(c.subjectId, [...(bySubject.get(c.subjectId) ?? []), c]);
  }
  for (const [subjectId, comps] of bySubject) {
    const from = col;
    for (const c of comps) {
      columns.push({ col, subjectId, componentId: c.componentId, kind: c.kind, full: c.full });
      col++;
    }
    subjectTotals.push({
      col,
      from,
      to: col - 1,
      name: comps[0].subjectName,
      full: comps.reduce((a, c) => a + c.full, 0),
    });
    col++;
  }
  return { columns, subjectTotals, lastCol: col - 1 };
}

export async function generateTemplate(
  input: TemplateInput,
  format: SpreadsheetFormat = "xlsx",
): Promise<{ buffer: Buffer; meta: TemplateMeta }> {
  const { columns, subjectTotals, lastCol } = buildPlan(input);
  const meta: TemplateMeta = {
    templateId: randomUUID(),
    examId: input.examId,
    classId: input.classId,
    sectionId: input.sectionId,
    version: input.version,
    allowDecimal: input.allowDecimal,
    rosterHash: rosterHash(input.roster),
    generatedAt: (input.generatedAt ?? new Date()).toISOString(),
    columns,
  };

  const existing = new Map<string, { marks: number | null; absent?: boolean }>();
  for (const e of input.existing ?? []) existing.set(`${e.enrollmentId}|${e.componentId}`, e);

  if (format === "csv" || format === "tsv") {
    const totalWidth = Math.max(lastCol, FIXED_COLS);
    const emptyRow = () => Array<string | number | null>(totalWidth).fill(null);

    const r1 = emptyRow();
    r1[0] = input.title;
    r1.push(`TSN_META:${Buffer.from(JSON.stringify(meta), "utf8").toString("base64url")}`);

    const r2 = emptyRow();
    ["ক্রম", "রোল", "আইডি", "নাম", "শাখা"].forEach((h, i) => {
      r2[i] = h;
    });
    for (const st of subjectTotals) r2[st.from - 1] = st.name;

    const r3 = emptyRow();
    for (const st of subjectTotals) r3[st.col - 1] = "মোট";
    for (const c of columns) r3[c.col - 1] = KIND_LABEL[c.kind] ?? c.kind;

    const r4 = emptyRow();
    for (const st of subjectTotals) r4[st.col - 1] = st.full;
    for (const c of columns) r4[c.col - 1] = c.full;

    const rows: (string | number | null)[][] = [r1, r2, r3, r4];
    input.roster.forEach((s, i) => {
      const row = emptyRow();
      row[0] = i + 1;
      row[1] = s.roll;
      row[2] = s.studentCode;
      row[3] = s.name;
      row[4] = s.section;
      for (const c of columns) {
        const prev = existing.get(`${s.enrollmentId}|${c.componentId}`);
        if (prev?.absent) row[c.col - 1] = "A";
        else if (prev && prev.marks !== null) row[c.col - 1] = prev.marks;
      }
      for (const st of subjectTotals) {
        let sum = 0;
        let hasAny = false;
        for (let ci = st.from; ci <= st.to; ci++) {
          const val = row[ci - 1];
          if (typeof val === "number") {
            sum += val;
            hasAny = true;
          }
        }
        row[st.col - 1] = hasAny ? sum : null;
      }
      rows.push(row);
    });
    return { buffer: serializeDelimited(rows, format === "tsv" ? "\t" : ","), meta };
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = "Taragonj Shishu Niketon";
  const ws = wb.addWorksheet(SHEET_MARKS, {
    views: [{ state: "frozen", xSplit: FIXED_COLS, ySplit: HEADER_ROWS }],
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  // ---- header rows
  ws.mergeCells(1, 1, 1, Math.max(lastCol, FIXED_COLS));
  ws.getCell(1, 1).value = safeText(input.title);
  ws.getCell(1, 1).font = { bold: true, size: 14 };
  ws.getCell(1, 1).alignment = { horizontal: "center" };

  ["ক্রম", "রোল", "আইডি", "নাম", "শাখা"].forEach((h, i) => {
    ws.mergeCells(2, i + 1, 4, i + 1);
    ws.getCell(2, i + 1).value = h;
  });
  for (const st of subjectTotals) {
    ws.mergeCells(2, st.from, 2, st.col);
    ws.getCell(2, st.from).value = safeText(st.name);
    ws.getCell(3, st.col).value = "মোট";
    ws.getCell(4, st.col).value = st.full;
  }
  for (const c of columns) {
    ws.getCell(3, c.col).value = KIND_LABEL[c.kind] ?? c.kind;
    ws.getCell(4, c.col).value = c.full;
  }
  for (let r = 2; r <= HEADER_ROWS; r++) {
    for (let c = 1; c <= lastCol; c++) {
      const cell = ws.getCell(r, c);
      cell.font = { bold: true };
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E7EB" } };
      cell.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };
    }
  }

  // ---- roster rows
  const first = HEADER_ROWS + 1;
  input.roster.forEach((s, i) => {
    const r = first + i;
    ws.getCell(r, 1).value = i + 1;
    ws.getCell(r, 2).value = s.roll;
    ws.getCell(r, 3).value = safeText(s.studentCode);
    ws.getCell(r, 4).value = safeText(s.name);
    ws.getCell(r, 5).value = safeText(s.section);
    for (let c = 1; c <= FIXED_COLS; c++) {
      const cell = ws.getCell(r, c);
      cell.protection = { locked: true };
      cell.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };
    }
    for (const c of columns) {
      const cell = ws.getCell(r, c.col);
      const prev = existing.get(`${s.enrollmentId}|${c.componentId}`);
      if (prev?.absent) cell.value = "A";
      else if (prev && prev.marks !== null) cell.value = prev.marks;
      cell.protection = { locked: false };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF9C3" } };
      cell.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };
      cell.alignment = { horizontal: "center" };
      const L = colLetter(c.col);
      cell.dataValidation = {
        type: "custom",
        allowBlank: true,
        showErrorMessage: true,
        errorStyle: "warning",
        errorTitle: "সতর্কতা: নম্বর যাচাই করুন",
        error: `০ থেকে ${c.full} এর মধ্যে সংখ্যা লিখুন, অথবা অনুপস্থিত হলে A লিখুন।`,
        formulae: [
          `OR(AND(ISNUMBER(${L}${r}),${L}${r}>=0,${L}${r}<=${L}$4${input.allowDecimal ? "" : `,${L}${r}=INT(${L}${r})`}),${L}${r}="A",${L}${r}="অনুপস্থিত")`,
        ],
      };
    }
    for (const st of subjectTotals) {
      const cell = ws.getCell(r, st.col);
      const rng = `${colLetter(st.from)}${r}:${colLetter(st.to)}${r}`;
      cell.value = { formula: `SUM(${rng})` };
      cell.protection = { locked: true };
      cell.alignment = { horizontal: "center" };
      cell.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };
    }
  });

  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 7;
  ws.getColumn(3).width = 14;
  ws.getColumn(4).width = 28;
  ws.getColumn(5).width = 8;
  for (let c = FIXED_COLS + 1; c <= lastCol; c++) ws.getColumn(c).width = 9;

  // Highlight cells still blank (conditional formatting is on top of the yellow fill).
  if (input.roster.length && columns.length) {
    const area = `${colLetter(FIXED_COLS + 1)}${first}:${colLetter(lastCol)}${first + input.roster.length - 1}`;
    ws.addConditionalFormatting({
      ref: area,
      rules: [
        {
          type: "expression",
          priority: 1,
          formulae: [`LEN(${colLetter(FIXED_COLS + 1)}${first})>0`],
          style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb: "FFFFFFFF" } } },
        },
      ],
    });
  }

  // Note: Do NOT call ws.protect(...) — Excel/WPS/Google Sheets must open with full auto-edit permission without asking for any password.
  // Server-side parser still strictly validates roster, IDs, headers and template metadata on upload.

  // ---- instructions
  const help = wb.addWorksheet(SHEET_HELP);
  HELP_LINES.forEach((line, i) => {
    help.getCell(i + 1, 1).value = line;
    if (i === 0) help.getCell(1, 1).font = { bold: true, size: 14 };
  });
  help.getColumn(1).width = 110;

  // ---- hidden meta
  const ms = wb.addWorksheet(SHEET_META, { state: "veryHidden" });
  ms.getCell(1, 1).value = "meta";
  ms.getCell(2, 1).value = JSON.stringify(meta);

  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  return { buffer, meta };
}

export function templateFileName(
  parts: { className: string; section: string; exam: string; subject: string; version: number },
  format: SpreadsheetFormat = "xlsx",
) {
  const clean = (s: string) => s.replace(/[\\/:*?"<>|\s]+/g, "-");
  return `${clean(parts.className)}_${clean(parts.section)}_${clean(parts.exam)}_${clean(parts.subject)}_v${parts.version}.${format}`;
}
