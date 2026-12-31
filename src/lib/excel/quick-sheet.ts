import ExcelJS from "exceljs";
import { checkFileType, readMeta } from "./parser";
import {
  formatExtension,
  parseDelimited,
  safeCellText,
  serializeDelimited,
  spreadsheetHeaders,
  type SpreadsheetFormat,
} from "./tabular";
import { HEADER_ROWS, MAX_ROWS, SHEET_MARKS, SHEET_META, type TemplateMeta } from "./types";

export type QuickSheetKind = "mcq" | "cq" | "practical" | "viva" | "total";

export interface QuickSheetColumn {
  key: string;
  subjectId?: string | null;
  componentId?: string | null;
  subjectName: string;
  kind: QuickSheetKind | string;
  fullMarks: number;
}

export interface QuickSheetRow {
  enrollmentId?: string | null;
  roll: number;
  name: string;
  studentCode?: string;
  fatherName?: string;
  phone?: string;
  marks: Record<string, string>;
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const bnToLatin = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
const ABSENT_RE = /^(a|ab|abs|absent|অনু|অনু\.|অনুপস্থিত)$/i;

const KIND_HEADER_LABEL: Record<QuickSheetKind, string> = {
  mcq: "MCQ",
  cq: "CQ",
  practical: "ব্যবহারিক",
  viva: "মৌখিক",
  total: "মোট",
};

const VALID_KINDS = new Set<QuickSheetKind>(["mcq", "cq", "practical", "viva", "total"]);

function normKind(raw: string | null | undefined): QuickSheetKind {
  const s = (raw ?? "").trim().toLowerCase();
  if (VALID_KINDS.has(s as QuickSheetKind)) return s as QuickSheetKind;
  if (/^(mcq|বহুনির্বাচনি|নৈর্ব্যক্তিক)$/i.test(s)) return "mcq";
  if (/^(cq|written|সৃজনশীল|লিখিত|তত্ত্বীয়)$/i.test(s)) return "cq";
  if (/^(practical|prac|ব্যবহারিক|ব্যব\.?)$/i.test(s)) return "practical";
  if (/^(viva|oral|মৌখিক)$/i.test(s)) return "viva";
  return "total";
}

export function formatQuickSheetColumnHeader(col: Pick<QuickSheetColumn, "subjectName" | "kind" | "fullMarks">): string {
  const k = normKind(col.kind);
  const sub = col.subjectName.trim();
  const full = Number(col.fullMarks) || 100;
  if (k === "total") return `${sub} (${full})`;
  return `${sub} - ${KIND_HEADER_LABEL[k]} (${full})`;
}

/** Parses column titles like "বাংলা - MCQ (30)", "Bangla CQ 70", "গণিত (100)", "ইংরেজি" cleanly. */
export function parseQuickSubjectHeader(
  rawHeader: string,
  defaultFullMarks = 100,
): { subjectName: string; kind: QuickSheetKind; fullMarks: number } {
  let text = bnToLatin(rawHeader.trim()).replace(/\s+/g, " ");
  let fullMarks: number | null = null;

  // 1. Extract trailing "(70)" or "[70]"
  const parenMatch = /^(.*?)\s*[\(\[]\s*(\d+(?:\.\d+)?)\s*[\)\]]\s*$/.exec(text);
  if (parenMatch) {
    const parsedNum = Number(parenMatch[2]);
    if (parsedNum > 0 && parsedNum <= 1000) {
      fullMarks = parsedNum;
      text = parenMatch[1].trim();
    }
  } else {
    // Also support trailing number after space only if preceded by a separator or component keyword, e.g. "বাংলা MCQ 30"
    const tailNumMatch = /^(.*?(?:mcq|cq|practical|prac|viva|written|বহুনির্বাচনি|সৃজনশীল|লিখিত|ব্যবহারিক|মৌখিক))\s+(\d+(?:\.\d+)?)$/i.exec(text);
    if (tailNumMatch) {
      const parsedNum = Number(tailNumMatch[2]);
      if (parsedNum > 0 && parsedNum <= 1000) {
        fullMarks = parsedNum;
        text = tailNumMatch[1].trim();
      }
    }
  }

  let kind: QuickSheetKind = "total";
  const kindPatterns: [RegExp, QuickSheetKind][] = [
    [/^(.*?)(?:\s*[-–:|/]\s*|\s+)(?:mcq|বহুনির্বাচনি|নৈর্ব্যক্তিক)$/i, "mcq"],
    [/^(.*?)\s*\(\s*(?:mcq|বহুনির্বাচনি|নৈর্ব্যক্তিক)\s*\)$/i, "mcq"],
    [/^(.*?)(?:\s*[-–:|/]\s*|\s+)(?:cq|written|সৃজনশীল|লিখিত|তত্ত্বীয়)$/i, "cq"],
    [/^(.*?)\s*\(\s*(?:cq|written|সৃজনশীল|লিখিত|তত্ত্বীয়)\s*\)$/i, "cq"],
    [/^(.*?)(?:\s*[-–:|/]\s*|\s+)(?:practical|prac|ব্যবহারিক|ব্যব\.?)$/i, "practical"],
    [/^(.*?)\s*\(\s*(?:practical|prac|ব্যবহারিক|ব্যব\.?)\s*\)$/i, "practical"],
    [/^(.*?)(?:\s*[-–:|/]\s*|\s+)(?:viva|oral|মৌখিক)$/i, "viva"],
    [/^(.*?)\s*\(\s*(?:viva|oral|মৌখিক)\s*\)$/i, "viva"],
    [/^(.*?)(?:\s*[-–:|/]\s*|\s+)(?:total|মোট)$/i, "total"],
    [/^(.*?)\s*\(\s*(?:total|মোট)\s*\)$/i, "total"],
  ];

  for (const [rx, k] of kindPatterns) {
    const m = rx.exec(text);
    if (m && m[1].trim()) {
      text = m[1].trim();
      kind = k;
      break;
    }
  }

  const defaultForKind = kind === "mcq" ? 30 : kind === "cq" ? 70 : kind === "practical" || kind === "viva" ? 25 : defaultFullMarks;
  return {
    subjectName: text || rawHeader.trim(),
    kind,
    fullMarks: fullMarks ?? defaultForKind,
  };
}

/** Builds an unlocked .xlsx / .csv / .tsv spreadsheet pre-populated with current students & subjects (including MCQ/CQ components). */
export async function buildQuickSheetBuffer(args: {
  format: SpreadsheetFormat;
  className?: string;
  sectionName?: string;
  columns: QuickSheetColumn[];
  students: QuickSheetRow[];
}): Promise<{ buffer: Buffer; fileName: string; headers: Record<string, string> }> {
  const cols =
    args.columns.length > 0
      ? args.columns
      : [
          { key: "tmp1", subjectName: "বাংলা", kind: "cq", fullMarks: 70 },
          { key: "tmp2", subjectName: "বাংলা", kind: "mcq", fullMarks: 30 },
          { key: "tmp3", subjectName: "ইংরেজি", kind: "total", fullMarks: 100 },
          { key: "tmp4", subjectName: "গণিত", kind: "total", fullMarks: 100 },
        ];

  const rowsToWrite: QuickSheetRow[] =
    args.students.length > 0
      ? args.students
      : [1, 2, 3, 4, 5].map((r) => ({ roll: r, name: "", studentCode: "", fatherName: "", phone: "", marks: {} }));

  const headerRow = ["রোল", "শিক্ষার্থীর নাম", "আইডি (ঐচ্ছিক)", "পিতার নাম (ঐচ্ছিক)", "মোবাইল (ঐচ্ছিক)", ...cols.map(formatQuickSheetColumnHeader)];
  const dataRows = rowsToWrite.map((stu) => [
    stu.roll,
    stu.name,
    stu.studentCode ?? "",
    stu.fatherName ?? "",
    stu.phone ?? "",
    ...cols.map((c) => {
      const v = String(stu.marks?.[c.key] ?? "").trim();
      if (!v) return "";
      const num = Number(bnToLatin(v));
      return Number.isFinite(num) && !ABSENT_RE.test(v) ? num : v;
    }),
  ]);

  const slug = [args.className, args.sectionName].filter(Boolean).join("_").replace(/[^\p{L}\p{N}_-]+/gu, "_") || "QuickResult";
  const fileName = `ResultSheet_${slug}.${args.format}`;

  if (args.format === "csv" || args.format === "tsv") {
    const buffer = serializeDelimited([headerRow, ...dataRows], args.format === "tsv" ? "\t" : ",");
    return {
      buffer,
      fileName,
      headers: spreadsheetHeaders(fileName, args.format, `ResultSheet.${args.format}`),
    };
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Marks Sheet", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const hr = ws.addRow(headerRow);
  hr.height = 28;
  hr.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFF2C230" }, size: 11 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF111111" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = {
      top: { style: "thin", color: { argb: "FFC8961E" } },
      bottom: { style: "thin", color: { argb: "FFC8961E" } },
      left: { style: "thin", color: { argb: "FF444444" } },
      right: { style: "thin", color: { argb: "FF444444" } },
    };
  });

  for (const rowVals of dataRows) {
    const safeVals = rowVals.map((v) => (typeof v === "string" ? safeCellText(v) : v));
    const r = ws.addRow(safeVals);
    r.eachCell((cell, colNumber) => {
      cell.alignment = {
        vertical: "middle",
        horizontal: colNumber === 2 || colNumber === 4 ? "left" : "center",
      };
      cell.border = {
        top: { style: "thin", color: { argb: "FFE8D49A" } },
        bottom: { style: "thin", color: { argb: "FFE8D49A" } },
        left: { style: "thin", color: { argb: "FFE8D49A" } },
        right: { style: "thin", color: { argb: "FFE8D49A" } },
      };
    });
  }

  ws.getColumn(1).width = 10;
  ws.getColumn(2).width = 26;
  ws.getColumn(3).width = 16;
  ws.getColumn(4).width = 22;
  ws.getColumn(5).width = 18;
  for (let i = 0; i < cols.length; i++) {
    ws.getColumn(6 + i).width = Math.max(16, formatQuickSheetColumnHeader(cols[i]).length + 4);
  }

  const ab = await wb.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(ab),
    fileName,
    headers: spreadsheetHeaders(fileName, "xlsx", "ResultSheet.xlsx"),
  };
}

function cellStr(v: ExcelJS.CellValue | string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "object") {
    if ("result" in v) return cellStr(v.result as ExcelJS.CellValue);
    if ("richText" in v) return cellStr(v.richText.map((t) => t.text).join(""));
    if ("text" in v) return String((v as { text: string }).text).trim();
  }
  return String(v).trim();
}

const SKIP_NON_SUBJECT_HEADERS = new Set([
  "sl",
  "sl.",
  "no",
  "ক্রম",
  "ক্রমিক",
  "ক্রমিক নং",
  "section",
  "শাখা",
  "class",
  "শ্রেণি",
  "শ্রেণী",
  "total marks",
  "total",
  "মোট নম্বর",
  "সর্বমোট",
  "gpa",
  "জিপিএ",
  "grade",
  "গ্রেড",
  "status",
  "result",
  "ফলাফল",
  "merit",
  "rank",
  "position",
  "মেধাক্রম",
  "অবস্থান",
  "remarks",
  "মন্তব্য",
]);

function normalizeFixedRole(h: string): "roll" | "name" | "code" | "father" | "phone" | "skip" | null {
  const clean = h.trim().replace(/\s*\(.*?\)\s*/g, "").trim();
  const lower = clean.toLowerCase();
  if (/^(রোল|roll|roll\s*no\.?|class\s*roll)$/i.test(clean)) return "roll";
  if (/^(শিক্ষার্থীর\s*নাম|নাম|student\s*name|name|student)$/i.test(clean)) return "name";
  if (/^(শিক্ষার্থীর?\s*আইডি|আইডি|student\s*id|student\s*code|id|code|roll\s*id)$/i.test(clean)) return "code";
  if (/^(পিতার?\s*নাম|পিতা|বাবা|father|father'?s?\s*name)$/i.test(clean)) return "father";
  if (/^(মোবাইল|ফোন|অভিভাবকের\s*মোবাইল|অভিভাবকের\s*ফোন|phone|mobile|guardian\s*phone)$/i.test(clean)) return "phone";
  if (SKIP_NON_SUBJECT_HEADERS.has(lower) || clean.startsWith("TSN_META:")) return "skip";
  return null;
}

function normCellMark(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  if (ABSENT_RE.test(s)) return "A";
  const lat = bnToLatin(s).replace(/,/g, ".");
  const n = Number(lat);
  return Number.isFinite(n) ? String(n) : s;
}

/**
 * Parses an uploaded Excel (.xlsx) or CSV/TSV file into Quick Result columns (including MCQ/CQ/Practical/Viva)
 * and student rows, supporting both simple 1-row sheets and formal 4-row templates.
 */
export async function parseQuickSheetBuffer(args: {
  buffer: Buffer;
  fileName: string;
  existingColumns?: QuickSheetColumn[];
}): Promise<{ columns: QuickSheetColumn[]; students: QuickSheetRow[] }> {
  const issue = checkFileType(args.buffer, args.fileName);
  if (issue) {
    throw new Error(issue.message);
  }

  const ext = formatExtension(args.fileName);
  let grid: string[][] = [];
  let isFormal4Row = false;

  if (ext === "xlsx") {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(args.buffer as unknown as ArrayBuffer);
    } catch {
      throw new Error("Excel (.xlsx) ফাইলটি পড়া যায়নি। সঠিক .xlsx ফাইল আপলোড করুন।");
    }
    const formalMarksWs = wb.getWorksheet(SHEET_MARKS);
    const metaWs = wb.getWorksheet(SHEET_META);
    const ws = formalMarksWs ?? wb.worksheets[0];
    if (!ws) throw new Error("ফাইলে কোনো ওয়ার্কশিট পাওয়া যায়নি।");
    isFormal4Row = Boolean(formalMarksWs && metaWs);

    const colCount = Math.max(ws.columnCount, ws.actualColumnCount, 1);
    const rowCount = ws.rowCount;
    for (let r = 1; r <= rowCount; r++) {
      const row = ws.getRow(r);
      const vals: string[] = [];
      for (let c = 1; c <= colCount; c++) {
        vals.push(cellStr(row.getCell(c).value));
      }
      grid.push(vals);
    }
  } else {
    const parsed = parseDelimited(args.buffer, ext);
    grid = parsed.map((row) => row.map((c) => (c ?? "").trim()));
    if (grid.length >= HEADER_ROWS && grid[0].some((c) => c.startsWith("TSN_META:"))) {
      isFormal4Row = true;
    }
  }

  // Drop empty trailing columns/rows
  while (grid.length > 0 && grid[grid.length - 1].every((c) => !c)) grid.pop();
  if (grid.length === 0) throw new Error("আপলোড করা ফাইলটি খালি।");

  const existingBySubKind = new Map<string, QuickSheetColumn>();
  for (const ec of args.existingColumns ?? []) {
    existingBySubKind.set(`${ec.subjectName.trim().toLowerCase()}|${normKind(ec.kind)}`, ec);
  }

  const resolveColumnMeta = (subName: string, rawKind: string, full: number, idx: number): QuickSheetColumn => {
    const k = normKind(rawKind);
    const hit = existingBySubKind.get(`${subName.trim().toLowerCase()}|${k}`);
    return {
      key: hit?.key ?? `up_${idx}_${Date.now()}`,
      subjectId: hit?.subjectId ?? null,
      componentId: hit?.componentId ?? null,
      subjectName: subName.trim(),
      kind: k,
      fullMarks: full,
    };
  };

  let headerIdx = -1;
  let dataStartIdx = -1;
  let rollCol = -1;
  let nameCol = -1;
  let codeCol = -1;
  let fatherCol = -1;
  let phoneCol = -1;
  const subCols: { colIdx: number; col: QuickSheetColumn }[] = [];

  if (isFormal4Row && grid.length >= HEADER_ROWS) {
    // Formal 4-row template: Row 2 (idx 1) has fixed labels + subject names; Row 3 (idx 2) component kinds; Row 4 (idx 3) full marks
    let formalMeta: TemplateMeta | null = null;
    try {
      formalMeta = await readMeta(args.buffer, args.fileName);
    } catch {
      formalMeta = null;
    }
    const metaByCol1 = new Map((formalMeta?.columns ?? []).map((mc) => [mc.col, mc]));

    const r2 = grid[1] ?? [];
    const r3 = grid[2] ?? [];
    const r4 = grid[3] ?? [];
    let lastSubName = "";
    const maxW = Math.max(r2.length, r3.length, r4.length);
    for (let c = 0; c < maxW; c++) {
      const h2 = r2[c] ?? "";
      const role = normalizeFixedRole(h2);
      if (role === "roll" && rollCol === -1) rollCol = c;
      else if (role === "name" && nameCol === -1) nameCol = c;
      else if (role === "code" && codeCol === -1) codeCol = c;
      else if (role === "father" && fatherCol === -1) fatherCol = c;
      else if (role === "phone" && phoneCol === -1) phoneCol = c;
      else if (role === "skip" || (!h2 && !r3[c] && !r4[c])) continue;
      else {
        const subName = h2 || lastSubName;
        if (h2) lastSubName = h2;
        const metaCol = metaByCol1.get(c + 1);
        if (formalMeta && !metaCol) {
          // Skip calculated subject-total columns inside formal templates
          continue;
        }
        const rawKind = metaCol?.kind ?? (r3[c] || "total");
        const kNorm = normKind(rawKind);
        if (!formalMeta && kNorm === "total" && subCols.some((x) => x.col.subjectName.toLowerCase() === subName.toLowerCase())) {
          // Skip summary total column when subject already has split components
          continue;
        }
        const full = metaCol?.full ?? Number(bnToLatin(r4[c] ?? ""));
        if (subName && Number.isFinite(full) && full > 0) {
          const resolved = resolveColumnMeta(subName, kNorm, full, c);
          if (metaCol) {
            resolved.subjectId = resolved.subjectId ?? metaCol.subjectId;
            resolved.componentId = resolved.componentId ?? metaCol.componentId;
          }
          subCols.push({ colIdx: c, col: resolved });
        }
      }
    }
    headerIdx = 1;
    dataStartIdx = HEADER_ROWS;
  } else {
    headerIdx = grid.findIndex((r) => !r.some((c) => c.startsWith("TSN_META:")) && r.filter(Boolean).length >= 2);
    if (headerIdx === -1) {
      throw new Error("ফাইলের হেডার সারি (রোল, নাম ও বিষয়ের নাম) চেনা যায়নি।");
    }
    const headers = grid[headerIdx];
    for (let c = 0; c < headers.length; c++) {
      const h = headers[c];
      if (!h) continue;
      const role = normalizeFixedRole(h);
      if (role === "roll" && rollCol === -1) {
        rollCol = c;
        continue;
      }
      if (role === "name" && nameCol === -1) {
        nameCol = c;
        continue;
      }
      if (role === "code" && codeCol === -1) {
        codeCol = c;
        continue;
      }
      if (role === "father" && fatherCol === -1) {
        fatherCol = c;
        continue;
      }
      if (role === "phone" && phoneCol === -1) {
        phoneCol = c;
        continue;
      }
      if (role === "skip") continue;

      const parsedSub = parseQuickSubjectHeader(h);
      subCols.push({
        colIdx: c,
        col: resolveColumnMeta(parsedSub.subjectName, parsedSub.kind, parsedSub.fullMarks, c),
      });
    }
    dataStartIdx = headerIdx + 1;
  }

  if (subCols.length === 0) {
    throw new Error("ফাইলে কোনো বিষয়ের কলাম পাওয়া যায়নি। প্রথমে 'নমুনা ডাউনলোড' করে দেখুন অথবা বিষয়ের নাম কলামে লিখুন।");
  }

  const rowsOut: QuickSheetRow[] = [];
  let seqRoll = 1;
  for (let r = dataStartIdx; r < grid.length && rowsOut.length < MAX_ROWS; r++) {
    const row = grid[r];
    if (!row || row.every((c) => !c)) continue;

    const rawRoll = rollCol >= 0 ? bnToLatin(row[rollCol] ?? "").trim() : "";
    const rollNum = rawRoll ? Math.trunc(Number(rawRoll)) : seqRoll;
    const roll = Number.isInteger(rollNum) && rollNum > 0 ? rollNum : seqRoll;
    seqRoll = Math.max(seqRoll + 1, roll + 1);

    const name = nameCol >= 0 ? (row[nameCol] ?? "").trim() : "";
    const studentCode = codeCol >= 0 ? (row[codeCol] ?? "").trim() : "";
    const fatherName = fatherCol >= 0 ? (row[fatherCol] ?? "").trim() : "";
    const phone = phoneCol >= 0 ? bnToLatin(row[phoneCol] ?? "").trim() : "";

    const marks: Record<string, string> = {};
    let hasAnyMark = false;
    for (const sc of subCols) {
      const m = normCellMark(row[sc.colIdx] ?? "");
      if (m) {
        marks[sc.col.key] = m;
        hasAnyMark = true;
      }
    }

    if (!name && !hasAnyMark && !studentCode) continue;
    rowsOut.push({
      roll,
      name,
      studentCode,
      fatherName,
      phone,
      marks,
    });
  }

  if (rowsOut.length === 0) {
    throw new Error("ফাইলে কোনো শিক্ষার্থীর নাম বা নম্বর পাওয়া যায়নি।");
  }

  return {
    columns: subCols.map((x) => x.col),
    students: rowsOut,
  };
}
