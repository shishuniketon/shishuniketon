import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fullySignedIn, getSession, STAFF_ROLES } from "@/lib/auth/session";
import { MAX_BYTES } from "@/lib/excel/types";
import { processUpload } from "@/lib/services/marks";
import { ServiceError } from "@/lib/services/util";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function POST(req: NextRequest, ctx: RouteContext<"/staff/exams/[id]/upload">) {
  const s = await getSession();
  if (!fullySignedIn(s) || !STAFF_ROLES.includes(s.role)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 100_000) {
    return NextResponse.json({ status: "rejected", issues: [{ code: "E_FILE_SIZE", severity: "error", message: "File is larger than 5 MB" }], missing: [], stats: {} }, { status: 413 });
  }
  const form = await req.formData();
  const file = form.get("file");
  const section = z.uuid().safeParse(form.get("section"));
  if (!(file instanceof File) || !section.success || !z.uuid().safeParse(id).success) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  try {
    const out = await processUpload(supabaseAdmin(), {
      examId: id,
      sectionId: section.data,
      fileName: file.name,
      buffer: Buffer.from(await file.arrayBuffer()),
      userId: s.userId,
      role: s.role,
    });
    return NextResponse.json(out);
  } catch (e) {
    return NextResponse.json({ error: e instanceof ServiceError ? e.message : "Upload failed" }, { status: 500 });
  }
}
