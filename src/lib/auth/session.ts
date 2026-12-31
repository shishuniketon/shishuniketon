import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export type Role = "super_admin" | "admin" | "teacher" | "student" | "guardian";

export interface Session {
  userId: string;
  role: Role;
  fullName: string;
  mustChangePassword: boolean;
  /** ok = nothing to do; enroll = admin has no authenticator yet; verify = admin must enter a code. */
  mfa: "ok" | "enroll" | "verify";
}

export const STAFF_ROLES: Role[] = ["super_admin", "admin", "teacher"];
export const ADMIN_ROLES: Role[] = ["super_admin", "admin"];
export const SUPER_ADMIN_ROLES: Role[] = ["super_admin"];

/** Returns the signed-in user's profile, or null. Verifies the token with Supabase, not just the cookie. */
export async function getSession(): Promise<Session | null> {
  // Auth checks read the clock (token expiry). Mark this as request-time so it is never prerendered.
  await connection();
  const db = await supabaseServer();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return null;
  const { data: p } = await db.from("profiles").select("role, full_name, is_active, must_change_password").eq("id", auth.user.id).maybeSingle();
  if (!p || !p.is_active) return null;
  const role = p.role as Role;

  let mfa: Session["mfa"] = "ok";
  if (ADMIN_ROLES.includes(role) && process.env.ENFORCE_ADMIN_MFA !== "false") {
    const { data: aal } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    mfa = aal?.currentLevel === "aal2" ? "ok" : aal?.nextLevel === "aal2" ? "verify" : "enroll";
  }
  return { userId: auth.user.id, role, fullName: p.full_name, mustChangePassword: p.must_change_password, mfa };
}

/** Route handlers have no redirect flow: they just need to know the caller is fully signed in. */
export function fullySignedIn(s: Session | null): s is Session {
  return !!s && !s.mustChangePassword && s.mfa === "ok";
}

export function homeFor(role: Role): string {
  return role === "student" || role === "guardian" ? "/portal" : "/staff";
}

/** Server-side guard. Call at the top of every protected page and server action. */
export async function requireRole(allowed: Role[]): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.mustChangePassword) redirect("/account/password");
  if (s.mfa === "enroll") redirect("/account/security");
  if (s.mfa === "verify") redirect("/account/mfa");
  if (!allowed.includes(s.role)) redirect(homeFor(s.role));
  return s;
}

export { loginEmail } from "./login-email";
