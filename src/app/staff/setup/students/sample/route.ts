import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_ROLES, fullySignedIn, getSession } from "@/lib/auth/session";
import { parseSpreadsheetFormat, serializeDelimited, spreadsheetHeaders } from "@/lib/excel/tabular";

const SAMPLE_ROWS = [
  ["roll", "name", "name_bn", "father", "mother", "guardian", "phone", "whatsapp", "email", "gender"],
  [1, "Rafi Hossain", "রাফি হোসেন", "Abdul Karim", "Fatema Begum", "Abdul Karim", "01711000001", "01711000001", "", "Boy"],
  [2, "Sumaiya Akter", "সুমাইয়া আক্তার", "Rafiqul Islam", "Salma Khatun", "Rafiqul Islam", "01711000002", "01711000002", "", "Girl"],
];

export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!fullySignedIn(s) || !ADMIN_ROLES.includes(s.role)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const format = parseSpreadsheetFormat(req.nextUrl.searchParams.get("format"));

  if (format !== "xlsx") {
    const buf = serializeDelimited(SAMPLE_ROWS, format === "tsv" ? "\t" : ",");
    return new NextResponse(new Uint8Array(buf), {
      headers: spreadsheetHeaders(`student-import-sample.${format}`, format, `student-import-sample.${format}`),
    });
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("শিক্ষার্থী");
  for (const row of SAMPLE_ROWS) ws.addRow(row);
  ws.getRow(1).font = { bold: true };
  ws.columns.forEach((c) => {
    c.width = 18;
  });

  const guide = wb.addWorksheet("নির্দেশনা");
  guide.addRow(["শিক্ষার্থী আমদানি করার সহজ নিয়ম"]);
  guide.addRow(["১. প্রথম পাতায় (শিক্ষার্থী) উদাহরণ দেওয়া ২টি সারি মুছে নিজের শিক্ষার্থীদের তথ্য বসান।"]);
  guide.addRow(["২. প্রথম সারির ইংরেজি নামগুলো (roll, name, ...) বদলাবেন না।"]);
  guide.addRow(["৩. শুধু roll এবং name ঘর পূরণ করলেই চলবে, বাকিগুলো না জানলে ফাঁকা রাখতে পারেন।"]);
  guide.addRow(["৪. একটি ফাইলে একটি শ্রেণি ও শাখার শিক্ষার্থীদের তথ্য দিয়ে আপলোড করুন।"]);
  guide.getColumn(1).width = 80;

  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  return new NextResponse(new Uint8Array(buf), {
    headers: spreadsheetHeaders("student-import-sample.xlsx", "xlsx", "student-import-sample.xlsx"),
  });
}
