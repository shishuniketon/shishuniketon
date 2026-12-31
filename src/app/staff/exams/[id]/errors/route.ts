import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fullySignedIn, getSession, STAFF_ROLES } from "@/lib/auth/session";
import { parseSpreadsheetFormat, serializeDelimited, spreadsheetHeaders } from "@/lib/excel/tabular";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function GET(req: NextRequest, ctx: RouteContext<"/staff/exams/[id]/errors">) {
  const s = await getSession();
  if (!fullySignedIn(s) || !STAFF_ROLES.includes(s.role)) return new NextResponse("Unauthorized", { status: 401 });
  const { id: examId } = await ctx.params;
  const uploadId = req.nextUrl.searchParams.get("upload");
  const format = parseSpreadsheetFormat(req.nextUrl.searchParams.get("format"));
  if (!z.uuid().safeParse(examId).success || !z.uuid().safeParse(uploadId).success) {
    return new NextResponse("Bad request", { status: 400 });
  }

  const db = supabaseAdmin();
  const { data: upload } = await db.from("mark_uploads").select("id, uploaded_by, exam_id").eq("id", uploadId!).single();
  if (!upload || upload.exam_id !== examId) return new NextResponse("Not found", { status: 404 });
  if (upload.uploaded_by !== s.userId && s.role !== "admin" && s.role !== "super_admin") {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const { data: issues } = await db
    .from("mark_upload_issues")
    .select("severity, code, row_no, col_no, message")
    .eq("upload_id", uploadId!)
    .order("row_no");

  const rows: (string | number)[][] = [
    ["ধরন", "সারি (Row)", "কলাম (Col)", "বার্তা"],
    ...(issues ?? []).map((i) => [i.severity === "error" ? "ভুল" : "সতর্কতা", i.row_no ?? "", i.col_no ?? "", i.message]),
  ];

  const buf =
    format === "xlsx"
      ? await (async () => {
          const wb = new ExcelJS.Workbook();
          const ws = wb.addWorksheet("ভুলের তালিকা");
          for (const row of rows) ws.addRow(row);
          ws.getRow(1).font = { bold: true };
          ws.getColumn(4).width = 65;
          return Buffer.from(await wb.xlsx.writeBuffer());
        })()
      : serializeDelimited(rows, format === "tsv" ? "\t" : ",");

  return new NextResponse(new Uint8Array(buf), {
    headers: spreadsheetHeaders(`upload-errors.${format}`, format, `upload-errors.${format}`),
  });
}
