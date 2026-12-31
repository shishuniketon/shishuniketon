import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fullySignedIn, getSession, STAFF_ROLES } from "@/lib/auth/session";
import { loadQuickResultContext } from "@/lib/services/quick-results";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!fullySignedIn(s) || !STAFF_ROLES.includes(s.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const q = req.nextUrl.searchParams;
  const sessionId = q.get("sessionId");
  const classId = q.get("classId");
  const examId = q.get("examId");
  const sectionId = q.get("sectionId");

  if (!z.uuid().safeParse(sessionId).success || !z.uuid().safeParse(classId).success) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (examId && examId !== "new" && !z.uuid().safeParse(examId).success) {
    return NextResponse.json({ error: "Invalid examId" }, { status: 400 });
  }
  if (sectionId && sectionId !== "new" && sectionId !== "none" && !z.uuid().safeParse(sectionId).success) {
    return NextResponse.json({ error: "Invalid sectionId" }, { status: 400 });
  }

  const data = await loadQuickResultContext(supabaseAdmin(), {
    examId: examId || "new",
    sessionId: sessionId!,
    classId: classId!,
    sectionId: sectionId && sectionId !== "new" ? sectionId : null,
  });
  return NextResponse.json(data);
}
