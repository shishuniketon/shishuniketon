import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fullySignedIn, getSession, STAFF_ROLES } from "@/lib/auth/session";
import {
  buildQuickSheetBuffer,
  parseQuickSheetBuffer,
  type QuickSheetColumn,
  type QuickSheetRow,
} from "@/lib/excel/quick-sheet";
import { parseSpreadsheetFormat } from "@/lib/excel/tabular";

const ColSchema = z.object({
  key: z.string().min(1).max(120),
  subjectId: z.string().nullable().optional(),
  componentId: z.string().nullable().optional(),
  subjectName: z.string().min(1).max(120),
  kind: z.string().min(1).max(30),
  fullMarks: z.coerce.number().positive().max(1000),
});

const RowSchema = z.object({
  enrollmentId: z.string().nullable().optional(),
  roll: z.coerce.number().int().min(1).max(10000),
  name: z.string().max(120).default(""),
  studentCode: z.string().max(40).optional(),
  fatherName: z.string().max(120).optional(),
  phone: z.string().max(30).optional(),
  marks: z.record(z.string(), z.string()).default({}),
});

const DownloadBodySchema = z.object({
  format: z.string().optional(),
  className: z.string().max(80).optional(),
  sectionName: z.string().max(80).optional(),
  columns: z.array(ColSchema).max(60),
  students: z.array(RowSchema).max(2000),
});

export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!fullySignedIn(s) || !STAFF_ROLES.includes(s.role)) {
    return NextResponse.json({ error: "অনুমতি নেই।" }, { status: 401 });
  }

  const ct = req.headers.get("content-type") ?? "";
  if (ct.includes("application/json")) {
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return NextResponse.json({ error: "অবৈধ অনুরোধ।" }, { status: 400 });
    }
    const parsed = DownloadBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "ফর্ম্যাট বা কলাম তথ্য সঠিক নয়।" }, { status: 400 });
    }
    const fmt = parseSpreadsheetFormat(parsed.data.format);
    const out = await buildQuickSheetBuffer({
      format: fmt,
      className: parsed.data.className,
      sectionName: parsed.data.sectionName,
      columns: parsed.data.columns as QuickSheetColumn[],
      students: parsed.data.students as QuickSheetRow[],
    });
    return new NextResponse(new Uint8Array(out.buffer), { headers: out.headers });
  }

  if (ct.includes("multipart/form-data")) {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "দয়া করে একটি .xlsx, .csv বা .tsv ফাইল নির্বাচন করুন।" }, { status: 400 });
    }
    let existingColumns: QuickSheetColumn[] = [];
    const existingRaw = form.get("existingColumns");
    if (typeof existingRaw === "string" && existingRaw.trim()) {
      try {
        const arr = JSON.parse(existingRaw);
        const checked = z.array(ColSchema).safeParse(arr);
        if (checked.success) existingColumns = checked.data;
      } catch {
        // Ignore malformed hint
      }
    }

    try {
      const buf = Buffer.from(await file.arrayBuffer());
      const result = await parseQuickSheetBuffer({
        buffer: buf,
        fileName: file.name,
        existingColumns,
      });
      return NextResponse.json(result);
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : "ফাইলটি পড়া যায়নি।" },
        { status: 400 },
      );
    }
  }

  return NextResponse.json({ error: "Unsupported Content-Type" }, { status: 415 });
}
