import ExcelJS from "exceljs";
import { formatExtension, looksLikeTextSpreadsheet, parseDelimited } from "./tabular";
import { rosterHash } from "./template";
import {
  FIXED_COLS,
  HEADER_ROWS,
  MAX_BYTES,
  MAX_ROWS,
  SHEET_MARKS,
  SHEET_META,
  type MissingItem,
  type ParseExpectation,
  type ParseOutcome,
  type ParsedMark,
  type TemplateMeta,
  type UploadIssue,
} from "./types";

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const toLatinDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
const ABSENT_TOKENS = new Set(["a", "অনুপস্থিত", "ab", "absent"]);

type Cell = string | number | null;

interface SheetGrid {
  rowCount: number;
  getCell(row: number, col: number): Cell;
}

function cellValue(v: ExcelJS.CellValue): Cell {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return v;
  if (typeof v === "string") return v.trim() === "" ? null : v.trim();
  if (typeof v === "object") {
    if ("result" in v) return cellValue(v.result as ExcelJS.CellValue);
    if ("richText" in v) return cellValue(v.richText.map((t) => t.text).join(""));
    if ("text" in v) return cellValue(String((v as { text: string }).text));
  }
  return String(v);
}

function reject(issues: UploadIssue[]): ParseOutcome {
  return {
    ok: false,
    status: "rejected",
    issues,
    marks: [],
    missing: [],
    stats: { rows: 0, entered: 0, absent: 0, missing: 0, ignored: 0 },
  };
}
const fatal = (code: UploadIssue["code"], message: string): ParseOutcome =>
  reject([{ code, severity: "error", message }]);

/** Magic-byte, text, size and macro check before parsing the spreadsheet. */
export function checkFileType(buf: Buffer, fileName: string): UploadIssue | null {
  const ext = formatExtension(fileName);
  if (ext !== "xlsx" && ext !== "csv" && ext !== "tsv") {
    return { code: "E_FILE_TYPE", severity: "error", message: "Only .xlsx, .csv, or .tsv files are accepted" };
  }
  if (buf.length > MAX_BYTES) {
    return { code: "E_FILE_SIZE", severity: "error", message: "File is larger than 5 MB" };
  }
  if (ext === "xlsx") {
    if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
      return { code: "E_FILE_TYPE", severity: "error", message: "This is not a valid Excel (.xlsx) file" };
    }
    if (buf.includes(Buffer.from("vbaProject.bin"))) {
      return { code: "E_FILE_TYPE", severity: "error", message: "Macro-enabled files are not accepted" };
    }
  } else if (!looksLikeTextSpreadsheet(buf)) {
    return { code: "E_FILE_TYPE", severity: "error", message: `This is not a valid .${ext} spreadsheet file` };
  }
  return null;
}

function extractMetaFromDelimited(rows: (string | null)[][]): TemplateMeta | null {
  for (let r = 0; r < Math.min(rows.length, 5); r++) {
    for (const cell of rows[r]) {
      if (cell && cell.startsWith("TSN_META:")) {
        try {
          return JSON.parse(Buffer.from(cell.slice("TSN_META:".length).trim(), "base64url").toString("utf8")) as TemplateMeta;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export async function parseUpload(buf: Buffer, fileName: string, exp: ParseExpectation): Promise<ParseOutcome> {
  const typeIssue = checkFileType(buf, fileName);
  if (typeIssue) return reject([typeIssue]);

  const ext = formatExtension(fileName);
  let meta: TemplateMeta | null = null;
  let grid: SheetGrid;

  if (ext === "xlsx") {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(buf as unknown as ArrayBuffer);
    } catch {
      return fatal("E_FILE_TYPE", "The file could not be read as an Excel workbook");
    }
    const ms = wb.getWorksheet(SHEET_META);
    const ws = wb.getWorksheet(SHEET_MARKS);
    if (!ms || !ws) return fatal("E_STRUCTURE", "Structure mismatch, template must not be modified");
    try {
      meta = JSON.parse(String(cellValue(ms.getCell(2, 1).value)));
    } catch {
      return fatal("E_STRUCTURE", "Structure mismatch, template must not be modified");
    }
    const lastRow = ws.actualRowCount > 0 ? ws.rowCount : 0;
    grid = {
      rowCount: lastRow,
      getCell: (r, c) => cellValue(ws.getCell(r, c).value),
    };
  } else {
    const rows = parseDelimited(buf, ext);
    meta = extractMetaFromDelimited(rows);
    if (!meta || rows.length < HEADER_ROWS) {
      return fatal("E_STRUCTURE", "Structure mismatch, please download a fresh CSV/TSV marks template and fill marks without removing headers");
    }
    grid = {
      rowCount: rows.length,
      getCell: (r, c) => {
        const val = rows[r - 1]?.[c - 1] ?? null;
        if (val === null) return null;
        if (/^-?\d+(\.\d+)?$/.test(val)) return Number(val);
        return val;
      },
    };
  }

  if (!meta) {
    return fatal("E_STRUCTURE", "Structure mismatch, template must not be modified");
  }

  if (meta.examId !== exp.examId || meta.classId !== exp.classId || (exp.sectionId && meta.sectionId !== exp.sectionId)) {
    return fatal(
      "E_TEMPLATE_MISMATCH",
      exp.className
        ? `This file is for a different class, exam or section than the one you selected (${exp.className})`
        : "This file belongs to a different class, exam or section than the one you selected",
    );
  }
  if (meta.version !== exp.version) {
    return fatal("E_TEMPLATE_OUTDATED", "Subject list has changed, please download a new template");
  }

  if (exp.allowedSubjectIds) {
    const bad = [...new Set(meta.columns.map((c) => c.subjectId))].filter((id) => !exp.allowedSubjectIds!.includes(id));
    if (bad.length) {
      const names = exp.components.filter((c) => bad.includes(c.subjectId)).map((c) => c.subjectName);
      return fatal("E_NOT_ASSIGNED", `You are not authorized to enter marks for ${[...new Set(names)].join(", ") || "this subject"}`);
    }
  }

  const expectedCols = exp.components.map((c) => `${c.subjectId}|${c.componentId}|${c.full}`);
  const fileCols = meta.columns.map((c) => `${c.subjectId}|${c.componentId}|${c.full}`);
  if (expectedCols.join(",") !== fileCols.join(",")) {
    return fatal("E_TEMPLATE_OUTDATED", "Subject list has changed, please download a new template");
  }
  for (const c of meta.columns) {
    if (Number(grid.getCell(4, c.col)) !== c.full) {
      return fatal("E_STRUCTURE", "Structure mismatch, template must not be modified");
    }
  }
  if (meta.rosterHash !== rosterHash(exp.roster)) {
    return fatal("E_TEMPLATE_OUTDATED", "The student list has changed, please download a new template");
  }

  if (grid.rowCount - HEADER_ROWS > MAX_ROWS) {
    return fatal("E_FILE_SIZE", `A file may contain at most ${MAX_ROWS} student rows`);
  }

  const issues: UploadIssue[] = [];
  const marks: ParsedMark[] = [];
  const byRoll = new Map(exp.roster.map((r) => [r.roll, r]));
  const seen = new Set<number>();
  const subjectName = new Map(exp.components.map((c) => [c.subjectId, c.subjectName]));
  const missingMap = new Map<string, MissingItem>();
  const stats = { rows: 0, entered: 0, absent: 0, missing: 0, ignored: 0 };

  for (let r = HEADER_ROWS + 1; r <= grid.rowCount; r++) {
    const rollRaw = grid.getCell(r, 2);
    const idRaw = grid.getCell(r, 3);
    const nameRaw = grid.getCell(r, 4);
    const blankRow = [rollRaw, idRaw, nameRaw].every((v) => v === null);
    if (blankRow) continue;

    const roll = Number(toLatinDigits(String(rollRaw ?? "")));
    const student = Number.isFinite(roll) ? byRoll.get(roll) : undefined;
    if (!student) {
      stats.ignored++;
      issues.push({ code: "W_EXTRA_ROW", severity: "warning", row: r, message: `Row ${r}: roll ${rollRaw ?? "?"} is not in the class list. Ignored` });
      continue;
    }
    if (seen.has(roll)) {
      issues.push({ code: "E_ROLL_NAME_MISMATCH", severity: "error", row: r, message: `Row ${r}: roll ${roll} appears more than once` });
      continue;
    }
    seen.add(roll);
    if (String(idRaw ?? "") !== student.studentCode || String(nameRaw ?? "") !== student.name) {
      issues.push({ code: "E_ROLL_NAME_MISMATCH", severity: "error", row: r, message: `Row ${r}: roll ${roll} does not match the student name or ID in the class list` });
      continue;
    }
    stats.rows++;

    for (const c of meta.columns) {
      const raw = grid.getCell(r, c.col);
      const where = `Roll ${roll}, ${subjectName.get(c.subjectId) ?? ""} ${c.kind.toUpperCase()}`;
      const base = { enrollmentId: student.enrollmentId, subjectId: c.subjectId, componentId: c.componentId, row: r, col: c.col };

      if (raw === null) {
        stats.missing++;
        marks.push({ ...base, marks: null, status: "missing" });
        const key = `${student.enrollmentId}|${c.subjectId}`;
        const m = missingMap.get(key) ?? {
          enrollmentId: student.enrollmentId,
          subjectId: c.subjectId,
          roll,
          name: student.name,
          section: student.section,
          subjectName: subjectName.get(c.subjectId) ?? "",
          kinds: [],
        };
        m.kinds.push(c.kind.toUpperCase());
        missingMap.set(key, m);
        issues.push({ code: "W_MISSING", severity: "warning", row: r, col: c.col, message: `${where}: marks missing` });
        continue;
      }

      if (typeof raw === "string" && ABSENT_TOKENS.has(raw.toLowerCase())) {
        stats.absent++;
        marks.push({ ...base, marks: null, status: "absent" });
        continue;
      }

      const num = typeof raw === "number" ? raw : Number(toLatinDigits(raw).replace(/,/g, "."));
      if (typeof raw === "string" && (raw === "" || !Number.isFinite(num))) {
        issues.push({ code: "E_NOT_NUMBER", severity: "error", row: r, col: c.col, message: `${where}: enter a number` });
        continue;
      }
      if (num < 0) {
        issues.push({ code: "E_NEGATIVE", severity: "error", row: r, col: c.col, message: `Roll ${roll}: marks cannot be less than 0` });
        continue;
      }
      if (num > c.full) {
        issues.push({ code: "E_OUT_OF_RANGE", severity: "error", row: r, col: c.col, message: `${where}: entered ${num}, full marks is ${c.full}` });
        continue;
      }
      if (!exp.allowDecimal && !Number.isInteger(num)) {
        issues.push({ code: "E_NOT_NUMBER", severity: "error", row: r, col: c.col, message: `${where}: decimal marks are not allowed` });
        continue;
      }
      if (Math.round(num * 100) / 100 !== num) {
        issues.push({ code: "E_NOT_NUMBER", severity: "error", row: r, col: c.col, message: `${where}: use at most 2 decimal places` });
        continue;
      }
      stats.entered++;
      marks.push({ ...base, marks: num, status: "value" });
    }
  }

  for (const s of exp.roster) {
    if (seen.has(s.roll)) continue;
    issues.push({ code: "W_MISSING", severity: "warning", message: `Roll ${s.roll} (${s.name}) is missing from the file` });
    for (const sid of new Set(meta.columns.map((c) => c.subjectId))) {
      missingMap.set(`${s.enrollmentId}|${sid}`, {
        enrollmentId: s.enrollmentId,
        subjectId: sid,
        roll: s.roll,
        name: s.name,
        section: s.section,
        subjectName: subjectName.get(sid) ?? "",
        kinds: meta.columns.filter((c) => c.subjectId === sid).map((c) => c.kind.toUpperCase()),
      });
      stats.missing += meta.columns.filter((c) => c.subjectId === sid).length;
    }
  }

  const hasError = issues.some((i) => i.severity === "error");
  const missing = [...missingMap.values()].sort((a, b) => a.roll - b.roll);
  if (hasError) {
    return { ok: false, status: "rejected", issues, marks: [], missing: [], stats };
  }
  if (missing.length) {
    return { ok: true, status: "needs_decision", issues, marks, missing, stats };
  }
  return { ok: true, status: "confirmed", issues, marks, missing: [], stats };
}

/** Reads the template metadata from either an .xlsx workbook or a .csv/.tsv spreadsheet. */
export async function readMeta(buf: Buffer, fileName?: string): Promise<TemplateMeta | null> {
  const ext = fileName ? formatExtension(fileName) : "";
  if (ext === "csv" || ext === "tsv" || (ext === "" && looksLikeTextSpreadsheet(buf))) {
    try {
      return extractMetaFromDelimited(parseDelimited(buf, ext || "csv"));
    } catch {
      return null;
    }
  }
  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ms = wb.getWorksheet(SHEET_META);
    return ms ? (JSON.parse(String(cellValue(ms.getCell(2, 1).value))) as TemplateMeta) : null;
  } catch {
    return null;
  }
}

export function describeMissing(m: MissingItem, className: string): string {
  return `Roll ${m.roll} · ${m.name} · ${className}, Section ${m.section}: ${m.subjectName}, ${m.kinds.join(" & ")} marks missing`;
}

export { FIXED_COLS };
