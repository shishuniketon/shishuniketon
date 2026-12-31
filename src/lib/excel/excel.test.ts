import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { parseUpload, readMeta } from "./parser";
import { buildQuickSheetBuffer, parseQuickSheetBuffer, parseQuickSubjectHeader } from "./quick-sheet";
import { parseDelimited, serializeDelimited } from "./tabular";
import { generateTemplate } from "./template";
import type { ParseExpectation, TemplateComponent, TemplateInput } from "./types";

const roster = Array.from({ length: 200 }, (_, i) => ({
  enrollmentId: `e${i + 1}`,
  roll: i + 1,
  studentCode: `S${1000 + i}`,
  name: `Student ${i + 1}`,
  section: "A",
}));
const components: TemplateComponent[] = [
  { subjectId: "bn", subjectName: "Bangla", componentId: "bn-mcq", kind: "mcq", full: 30 },
  { subjectId: "bn", subjectName: "Bangla", componentId: "bn-cq", kind: "cq", full: 70 },
  { subjectId: "en", subjectName: "English", componentId: "en-t", kind: "total", full: 100 },
];
const input: TemplateInput = {
  title: "Class 3 A Half-Yearly 2026",
  examId: "x1",
  classId: "c3",
  sectionId: "sA",
  version: 1,
  allowDecimal: false,
  roster,
  components,
};
const exp: ParseExpectation = {
  examId: "x1",
  classId: "c3",
  sectionId: "sA",
  version: 1,
  allowDecimal: false,
  allowedSubjectIds: null,
  roster,
  components,
  className: "Class 3",
};

type Edit = (ws: ExcelJS.Worksheet) => void;
async function filled(edit?: Edit, i = input): Promise<Buffer> {
  const { buffer } = await generateTemplate(i);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.getWorksheet("নম্বর")!;
  // Fill every student with valid marks: cols 6,7 (Bangla), 9 (English). col 8 is Bangla total.
  for (let r = 5; r < 5 + i.roster.length; r++) {
    ws.getCell(r, 6).value = 20;
    ws.getCell(r, 7).value = 50;
    ws.getCell(r, 9).value = 70;
  }
  edit?.(ws);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const run = (buf: Buffer, e: ParseExpectation = exp, name = "marks.xlsx") => parseUpload(buf, name, e);

describe("template generation", () => {
  it("creates the sheets, locked roster and metadata", async () => {
    const { buffer, meta } = await generateTemplate(input);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    expect(wb.getWorksheet("নম্বর")).toBeTruthy();
    expect(wb.getWorksheet("নির্দেশনা")).toBeTruthy();
    expect(wb.getWorksheet("_meta")?.state).toBe("veryHidden");
    expect(meta.columns).toHaveLength(3);
    const ws = wb.getWorksheet("নম্বর")!;
    expect(ws.getCell(5, 4).value).toBe("Student 1");
    expect(ws.getCell(5, 4).protection?.locked).not.toBe(false);
    expect(ws.getCell(5, 6).protection?.locked).toBe(false);
    expect((ws as unknown as { sheetProtection?: { sheet?: boolean } }).sheetProtection?.sheet).not.toBe(true);
    expect(ws.getCell(4, 8).value).toBe(100); // Bangla total full marks
  });

  it("pre-fills existing marks", async () => {
    const { buffer } = await generateTemplate({
      ...input,
      existing: [
        { enrollmentId: "e1", componentId: "bn-mcq", marks: 25 },
        { enrollmentId: "e2", componentId: "bn-mcq", marks: null, absent: true },
      ],
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("নম্বর")!;
    expect(ws.getCell(5, 6).value).toBe(25);
    expect(ws.getCell(6, 6).value).toBe("A");
  });

  it("neutralises formula injection in names", async () => {
    const { buffer } = await generateTemplate({
      ...input,
      roster: [{ ...roster[0], name: "=HYPERLINK(\"http://evil\")" }],
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    expect(String(wb.getWorksheet("নম্বর")!.getCell(5, 4).value).startsWith("'")).toBe(true);
  });
});

describe("upload parsing", () => {
  it("accepts a clean 200-student file quickly", async () => {
    const buf = await filled();
    const t = Date.now();
    const r = await run(buf);
    expect(Date.now() - t).toBeLessThan(5000);
    expect(r.status).toBe("confirmed");
    expect(r.stats.entered).toBe(600);
    expect(r.marks).toHaveLength(600);
  });

  it("reports exact row and column for out-of-range, non-numeric and negative values", async () => {
    const r = await run(
      await filled((ws) => {
        ws.getCell(16, 7).value = 45 + 30; // roll 12 Bangla CQ > 70
        ws.getCell(11, 6).value = "abc"; // roll 7 Bangla MCQ
        ws.getCell(13, 9).value = -3; // roll 9 English
      }),
    );
    expect(r.status).toBe("rejected");
    expect(r.marks).toHaveLength(0);
    const codes = r.issues.map((i) => i.code).sort();
    expect(codes).toEqual(["E_NEGATIVE", "E_NOT_NUMBER", "E_OUT_OF_RANGE"]);
    expect(r.issues.find((i) => i.code === "E_OUT_OF_RANGE")!.message).toBe("Roll 12, Bangla CQ: entered 75, full marks is 70");
    expect(r.issues.find((i) => i.code === "E_NOT_NUMBER")!.message).toBe("Roll 7, Bangla MCQ: enter a number");
    expect(r.issues.find((i) => i.code === "E_NEGATIVE")!.message).toBe("Roll 9: marks cannot be less than 0");
  });

  it("treats A and অনুপস্থিত as absent and 0 as a real zero", async () => {
    const r = await run(
      await filled((ws) => {
        ws.getCell(5, 6).value = "A";
        ws.getCell(6, 6).value = "অনুপস্থিত";
        ws.getCell(7, 6).value = 0;
        ws.getCell(8, 6).value = "২৫"; // Bangla digits
      }),
    );
    expect(r.status).toBe("confirmed");
    expect(r.stats.absent).toBe(2);
    const m = (row: number) => r.marks.find((x) => x.row === row && x.col === 6)!;
    expect(m(5).status).toBe("absent");
    expect(m(7)).toMatchObject({ status: "value", marks: 0 });
    expect(m(8).marks).toBe(25);
  });

  it("raises a missing alert for blanks and groups components per subject", async () => {
    const r = await run(
      await filled((ws) => {
        ws.getCell(19, 6).value = null; // roll 15 Bangla MCQ
        ws.getCell(19, 7).value = null; // roll 15 Bangla CQ
        ws.getCell(27, 9).value = null; // roll 23 English
      }),
    );
    expect(r.status).toBe("needs_decision");
    expect(r.missing).toHaveLength(2);
    expect(r.missing[0]).toMatchObject({ roll: 15, subjectName: "Bangla", kinds: ["MCQ", "CQ"] });
    expect(r.missing[1]).toMatchObject({ roll: 23, subjectName: "English", kinds: ["TOTAL"] });
  });

  it("ignores rows outside the roster with a warning", async () => {
    const r = await run(
      await filled((ws) => {
        const row = 5 + roster.length;
        ws.getCell(row, 2).value = 999;
        ws.getCell(row, 3).value = "X";
        ws.getCell(row, 4).value = "Intruder";
      }),
    );
    expect(r.status).toBe("confirmed");
    expect(r.stats.ignored).toBe(1);
    expect(r.issues.some((i) => i.code === "W_EXTRA_ROW")).toBe(true);
  });

  it("rejects a roll whose name was altered", async () => {
    const r = await run(await filled((ws) => (ws.getCell(10, 4).value = "Someone Else")));
    expect(r.status).toBe("rejected");
    expect(r.issues[0].code).toBe("E_ROLL_NAME_MISMATCH");
  });

  it("rejects a file for another class", async () => {
    const r = await run(await filled(), { ...exp, classId: "c4" });
    expect(r.issues[0].code).toBe("E_TEMPLATE_MISMATCH");
  });

  it("rejects an outdated template version", async () => {
    const r = await run(await filled(), { ...exp, version: 2 });
    expect(r.issues[0].code).toBe("E_TEMPLATE_OUTDATED");
  });

  it("rejects when the subject list changed since download", async () => {
    const r = await run(await filled(), { ...exp, components: components.slice(0, 2) });
    expect(r.issues[0].code).toBe("E_TEMPLATE_OUTDATED");
  });

  it("rejects subjects the user is not assigned to", async () => {
    const r = await run(await filled(), { ...exp, allowedSubjectIds: ["bn"] });
    expect(r.issues[0].code).toBe("E_NOT_ASSIGNED");
    expect(r.issues[0].message).toContain("English");
  });

  it("rejects modified full marks in the header", async () => {
    const r = await run(await filled((ws) => (ws.getCell(4, 7).value = 999)));
    expect(r.issues[0].code).toBe("E_STRUCTURE");
  });

  it("rejects decimals when disabled and allows them when enabled", async () => {
    const edit: Edit = (ws) => (ws.getCell(5, 6).value = 7.5);
    expect((await run(await filled(edit))).status).toBe("rejected");
    const on = { ...input, allowDecimal: true };
    const r = await run(await filled(edit, on), { ...exp, allowDecimal: true });
    expect(r.status).toBe("confirmed");
  });

  it("rejects non-xlsx, fake and macro files", async () => {
    expect((await run(Buffer.from("hello"), exp, "a.xlsx")).issues[0].code).toBe("E_FILE_TYPE");
    expect((await run(await filled(), exp, "a.xlsm")).issues[0].code).toBe("E_FILE_TYPE");
    const macro = Buffer.concat([await filled(), Buffer.from("vbaProject.bin")]);
    expect((await run(macro)).issues[0].message).toMatch(/Macro/);
  });

  it("rejects files over 5 MB", async () => {
    const big = Buffer.concat([Buffer.from("PK"), Buffer.alloc(5 * 1024 * 1024 + 1)]);
    expect((await run(big)).issues[0].code).toBe("E_FILE_SIZE");
  });
});

describe("csv, tsv and unlocked spreadsheet workflows", () => {
  it("generates CSV with UTF-8 BOM, supports Bangla numerals and A, and roundtrips cleanly", async () => {
    const smallRoster = roster.slice(0, 3);
    const smallInput: TemplateInput = {
      ...input,
      roster: smallRoster,
      existing: [
        { enrollmentId: "e1", componentId: "bn-mcq", marks: 22 },
        { enrollmentId: "e1", componentId: "bn-cq", marks: 55 },
        { enrollmentId: "e1", componentId: "en-t", marks: 80 },
        { enrollmentId: "e2", componentId: "bn-mcq", marks: null, absent: true },
        { enrollmentId: "e2", componentId: "bn-cq", marks: 48 },
        { enrollmentId: "e2", componentId: "en-t", marks: 65 },
        { enrollmentId: "e3", componentId: "bn-mcq", marks: 29 },
        { enrollmentId: "e3", componentId: "bn-cq", marks: 61 },
        { enrollmentId: "e3", componentId: "en-t", marks: 90 },
      ],
    };
    const { buffer } = await generateTemplate(smallInput, "csv");
    // UTF-8 BOM ensures Bangla renders properly in Excel
    expect(buffer.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(true);
    const meta = await readMeta(buffer, "marks.csv");
    expect(meta?.examId).toBe("x1");

    // Simulate user editing a CSV cell with Bangla numerals ("২৯" -> "২৮")
    const grid = parseDelimited(buffer, "csv");
    grid[6][5] = "২৮"; // Row 7 (e3) col 6 (bn-mcq)
    const edited = serializeDelimited(grid, ",");

    const out = await parseUpload(edited, "marks.csv", { ...exp, roster: smallRoster });
    expect(out.status).toBe("confirmed");
    expect(out.stats.entered).toBe(8);
    expect(out.stats.absent).toBe(1);
    expect(out.marks.find((m) => m.enrollmentId === "e3" && m.componentId === "bn-mcq")?.marks).toBe(28);
  });

  it("generates TSV and roundtrips through parseUpload", async () => {
    const smallRoster = roster.slice(0, 2);
    const { buffer } = await generateTemplate(
      {
        ...input,
        roster: smallRoster,
        existing: [
          { enrollmentId: "e1", componentId: "bn-mcq", marks: 20 },
          { enrollmentId: "e1", componentId: "bn-cq", marks: 50 },
          { enrollmentId: "e1", componentId: "en-t", marks: 75 },
          { enrollmentId: "e2", componentId: "bn-mcq", marks: 18 },
          { enrollmentId: "e2", componentId: "bn-cq", marks: 52 },
          { enrollmentId: "e2", componentId: "en-t", marks: 82 },
        ],
      },
      "tsv",
    );
    const out = await parseUpload(buffer, "marks.tsv", { ...exp, roster: smallRoster });
    expect(out.status).toBe("confirmed");
    expect(out.stats.entered).toBe(6);
  });

  it("rejects binary fake CSV, unsupported extensions, and tampered CSV headers", async () => {
    const xlsxBuf = await filled();
    expect((await parseUpload(xlsxBuf, "renamed.csv", exp)).issues[0].code).toBe("E_FILE_TYPE");
    expect((await parseUpload(xlsxBuf, "marks.pdf", exp)).issues[0].code).toBe("E_FILE_TYPE");

    const { buffer: csvBuf } = await generateTemplate({ ...input, roster: roster.slice(0, 1) }, "csv");
    const grid = parseDelimited(csvBuf, "csv");
    grid[3][6] = "999"; // Alter full marks header cell
    const tampered = serializeDelimited(grid, ",");
    const out = await parseUpload(tampered, "marks.csv", { ...exp, roster: roster.slice(0, 1) });
    expect(out.status).toBe("rejected");
    expect(out.issues[0].code).toBe("E_STRUCTURE");
  });

  it("serializes and parses quoted commas, newlines, Bangla script, and formula guards", () => {
    const buf = serializeDelimited(
      [
        ["roll", "name", "note"],
        [1, "রাফি হোসেন, জুনিয়র", "=SUM(A1:A2)"],
      ],
      ",",
    );
    const parsed = parseDelimited(buf, "csv");
    expect(parsed).toEqual([
      ["roll", "name", "note"],
      ["1", "রাফি হোসেন, জুনিয়র", "'=SUM(A1:A2)"],
    ]);
  });
});

describe("quick result Excel/CSV/TSV sheet with MCQ/CQ support", () => {
  it("parses MCQ, CQ, Practical, Viva and Total subject column headers", () => {
    expect(parseQuickSubjectHeader("বাংলা - MCQ (30)")).toEqual({ subjectName: "বাংলা", kind: "mcq", fullMarks: 30 });
    expect(parseQuickSubjectHeader("বাংলা - CQ (৭০)")).toEqual({ subjectName: "বাংলা", kind: "cq", fullMarks: 70 });
    expect(parseQuickSubjectHeader("Bangla CQ 70")).toEqual({ subjectName: "Bangla", kind: "cq", fullMarks: 70 });
    expect(parseQuickSubjectHeader("ICT - ব্যবহারিক (25)")).toEqual({ subjectName: "ICT", kind: "practical", fullMarks: 25 });
    expect(parseQuickSubjectHeader("English (100)")).toEqual({ subjectName: "English", kind: "total", fullMarks: 100 });
    expect(parseQuickSubjectHeader("গণিত")).toEqual({ subjectName: "গণিত", kind: "total", fullMarks: 100 });
  });

  it("builds unlocked .xlsx and parses back with MCQ + CQ marks preserved", async () => {
    const cols = [
      { key: "k1", subjectId: "sub-bn", componentId: "comp-cq", subjectName: "বাংলা", kind: "cq", fullMarks: 70 },
      { key: "k2", subjectId: "sub-bn", componentId: "comp-mcq", subjectName: "বাংলা", kind: "mcq", fullMarks: 30 },
      { key: "k3", subjectId: "sub-en", componentId: "comp-en", subjectName: "ইংরেজি", kind: "total", fullMarks: 100 },
    ];
    const students = [
      { roll: 1, name: "রাফি ইসলাম", marks: { k1: "62", k2: "27", k3: "88" } },
      { roll: 2, name: "মীম আক্তার", marks: { k1: "50", k2: "A", k3: "74" } },
    ];
    const built = await buildQuickSheetBuffer({ format: "xlsx", className: "ষষ্ঠ", sectionName: "ক", columns: cols, students });

    // Confirm no worksheet protection is applied
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(built.buffer as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    expect((ws as unknown as { sheetProtection?: { sheet?: boolean } }).sheetProtection?.sheet).not.toBe(true);

    const parsed = await parseQuickSheetBuffer({ buffer: built.buffer, fileName: "Quick.xlsx", existingColumns: cols });
    expect(parsed.columns.map((c) => `${c.subjectName}:${c.kind}:${c.fullMarks}`)).toEqual([
      "বাংলা:cq:70",
      "বাংলা:mcq:30",
      "ইংরেজি:total:100",
    ]);
    expect(parsed.columns[0].subjectId).toBe("sub-bn");
    expect(parsed.columns[1].componentId).toBe("comp-mcq");
    expect(parsed.students).toHaveLength(2);
    expect(parsed.students[0]).toMatchObject({ roll: 1, name: "রাফি ইসলাম", marks: { k1: "62", k2: "27", k3: "88" } });
    expect(parsed.students[1].marks.k2).toBe("A");
  });

  it("imports custom CSV sheets without Student IDs and formal 4-row templates", async () => {
    const csv = serializeDelimited(
      [
        ["রোল", "নাম", "বাংলা - CQ (70)", "বাংলা - MCQ (30)", "গণিত (100)"],
        ["১", "তানভীর হাসান", "৫৮", "২৫", "৯২"],
        ["২", "সাদিয়া খান", "60", "28", "অনু."],
      ],
      ",",
    );
    const outCsv = await parseQuickSheetBuffer({ buffer: csv, fileName: "custom.csv" });
    expect(outCsv.columns.map((c) => `${c.subjectName}:${c.kind}:${c.fullMarks}`)).toEqual([
      "বাংলা:cq:70",
      "বাংলা:mcq:30",
      "গণিত:total:100",
    ]);
    expect(outCsv.students[0].roll).toBe(1);
    expect(outCsv.students[0].name).toBe("তানভীর হাসান");
    expect(Object.values(outCsv.students[0].marks)).toEqual(["58", "25", "92"]);
    expect(Object.values(outCsv.students[1].marks)).toEqual(["60", "28", "A"]);

    // Formal 4-row workbook also imports cleanly into quick sheet
    const formalBuf = await filled();
    const outFormal = await parseQuickSheetBuffer({ buffer: formalBuf, fileName: "formal.xlsx" });
    expect(outFormal.columns.map((c) => `${c.subjectName}:${c.kind}:${c.fullMarks}`)).toEqual([
      "Bangla:mcq:30",
      "Bangla:cq:70",
      "English:total:100",
    ]);
    expect(outFormal.students.length).toBe(200);
  });
});
