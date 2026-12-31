import { NextResponse, type NextRequest } from "next/server";
import { fullySignedIn, getSession, SUPER_ADMIN_ROLES } from "@/lib/auth/session";
import { spreadsheetHeaders } from "@/lib/excel/tabular";
import { exportDelimitedTable, exportExcelSummary, exportFullJsonBackup, type BackupDataset } from "@/lib/services/backup";
import { supabaseAdmin } from "@/lib/supabase/admin";

const VALID_TABLES: BackupDataset[] = ["students", "teachers", "results", "ledger"];

export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!fullySignedIn(s) || !SUPER_ADMIN_ROLES.includes(s.role)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const format = (req.nextUrl.searchParams.get("format") ?? "xlsx").toLowerCase();
  const tableRaw = (req.nextUrl.searchParams.get("table") ?? "students").toLowerCase();
  const table: BackupDataset = VALID_TABLES.includes(tableRaw as BackupDataset) ? (tableRaw as BackupDataset) : "students";
  const db = supabaseAdmin();
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "json") {
    const dump = await exportFullJsonBackup(db);
    return new NextResponse(JSON.stringify(dump, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="tss-backup-${stamp}.json"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (format === "csv" || format === "tsv") {
    const buf = await exportDelimitedTable(db, table, format);
    return new NextResponse(new Uint8Array(buf), {
      headers: spreadsheetHeaders(`tss-${table}-${stamp}.${format}`, format, `tss-${table}-${stamp}.${format}`),
    });
  }

  const buf = await exportExcelSummary(db);
  return new NextResponse(new Uint8Array(buf), {
    headers: spreadsheetHeaders(`tss-backup-${stamp}.xlsx`, "xlsx", `tss-backup-${stamp}.xlsx`),
  });
}
