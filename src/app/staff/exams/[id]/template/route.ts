import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fullySignedIn, getSession, STAFF_ROLES } from "@/lib/auth/session";
import { parseSpreadsheetFormat, spreadsheetHeaders } from "@/lib/excel/tabular";
import { buildTemplate } from "@/lib/services/marks";
import { ServiceError } from "@/lib/services/util";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function GET(req: NextRequest, ctx: RouteContext<"/staff/exams/[id]/template">) {
  const s = await getSession();
  if (!fullySignedIn(s) || !STAFF_ROLES.includes(s.role)) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  const q = req.nextUrl.searchParams;
  const parsed = z.object({ examId: z.uuid(), section: z.uuid(), subjects: z.string().optional() }).safeParse({ examId: id, section: q.get("section"), subjects: q.get("subjects") ?? undefined });
  if (!parsed.success) return new NextResponse("Bad request", { status: 400 });
  const subjectIds = parsed.data.subjects ? parsed.data.subjects.split(",").filter(Boolean) : null;
  if (subjectIds && !subjectIds.every((x) => z.uuid().safeParse(x).success)) return new NextResponse("Bad request", { status: 400 });
  const format = parseSpreadsheetFormat(q.get("format"));

  try {
    const t = await buildTemplate(supabaseAdmin(), { examId: id, sectionId: parsed.data.section, subjectIds, userId: s.userId, role: s.role, format });
    return new NextResponse(new Uint8Array(t.buffer), {
      headers: spreadsheetHeaders(t.fileName, format, `template-v${t.meta.version}.${format}`),
    });
  } catch (e) {
    return new NextResponse(e instanceof ServiceError ? e.message : "Could not create the template", { status: e instanceof ServiceError ? 403 : 500 });
  }
}
