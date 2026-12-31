import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Landing point of the emailed reset link. It trades the one-time code for a session,
 * then sends the user to the existing change-password page.
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  if (code) {
    const db = await supabaseServer();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/account/password", req.url));
  }
  return NextResponse.redirect(new URL("/forgot-password?expired=1", req.url));
}
