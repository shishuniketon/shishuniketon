"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession, homeFor } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { supabaseServer } from "@/lib/supabase/server";

export interface EnrollStart {
  error?: string;
  factorId?: string;
  qr?: string;
  secret?: string;
}
export interface CodeState {
  error?: string;
}

const code = z.string().regex(/^\d{6}$/);

/** Creates a fresh authenticator enrolment. Unfinished earlier attempts are removed first. */
export async function startEnroll(): Promise<EnrollStart> {
  const s = await getSession();
  if (!s) redirect("/login");
  const db = await supabaseServer();
  const { data: list } = await db.auth.mfa.listFactors();
  for (const f of list?.all ?? []) if (f.status === "unverified") await db.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: `auth-${Date.now()}` });
  if (error || !data) return { error: "অথেনটিকেটর চালু করা যায়নি। আবার চেষ্টা করুন।" };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

async function challengeAndVerify(factorId: string, token: string): Promise<boolean> {
  const db = await supabaseServer();
  const { data: ch, error } = await db.auth.mfa.challenge({ factorId });
  if (error || !ch) return false;
  const { error: ve } = await db.auth.mfa.verify({ factorId, challengeId: ch.id, code: token });
  return !ve;
}

export async function verifyEnroll(_p: CodeState, form: FormData): Promise<CodeState> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!rateLimit(`mfa:${s.userId}`, 8, 60_000)) return { error: "অনেকবার চেষ্টা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।" };
  const parsed = z.object({ factorId: z.uuid(), code }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "৬ সংখ্যার কোড দিন।" };
  if (!(await challengeAndVerify(parsed.data.factorId, parsed.data.code))) return { error: "কোডটি সঠিক নয়।" };
  redirect(homeFor(s.role));
}

export async function verifyLogin(_p: CodeState, form: FormData): Promise<CodeState> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!rateLimit(`mfa:${s.userId}`, 8, 60_000)) return { error: "অনেকবার চেষ্টা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।" };
  const parsed = code.safeParse(String(form.get("code") ?? ""));
  if (!parsed.success) return { error: "৬ সংখ্যার কোড দিন।" };
  const db = await supabaseServer();
  const { data } = await db.auth.mfa.listFactors();
  const factor = data?.totp?.find((f) => f.status === "verified");
  if (!factor) redirect("/account/security");
  if (!(await challengeAndVerify(factor.id, parsed.data))) return { error: "কোডটি সঠিক নয়।" };
  redirect(homeFor(s.role));
}
