import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_ROLES, fullySignedIn, getSession } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!fullySignedIn(s) || !ADMIN_ROLES.includes(s.role)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const path = req.nextUrl.searchParams.get("path");
  if (!path || path.includes("..")) return new NextResponse("Bad request", { status: 400 });
  const { data, error } = await supabaseAdmin().storage.from("admission-docs").createSignedUrl(path, 120);
  if (error || !data?.signedUrl) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
