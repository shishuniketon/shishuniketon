import { NextResponse } from "next/server";
import { ADMIN_ROLES, fullySignedIn, getSession } from "@/lib/auth/session";
import { searchExistingGuardians } from "@/lib/services/guardians";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function GET(req: Request) {
  const s = await getSession();
  if (!fullySignedIn(s) || !ADMIN_ROLES.includes(s.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const phone = searchParams.get("phone")?.trim() ?? "";
  const q = searchParams.get("q")?.trim() ?? "";
  if (phone.replace(/[^\d০-৯]/g, "").length < 5 && q.length < 2) {
    return NextResponse.json({ matches: [] });
  }
  const matches = await searchExistingGuardians(supabaseAdmin(), { phone, q });
  return NextResponse.json({ matches });
}
