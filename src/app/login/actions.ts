"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession, homeFor, loginEmail } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { supabaseServer } from "@/lib/supabase/server";

export interface LoginState {
  error?: string;
}

const schema = z.object({
  identifier: z.string().trim().min(3).max(120),
  password: z.string().min(1).max(200),
  next: z.string().optional(),
});

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!rateLimit(`login:${ip}`, 10, 60_000)) return { error: "অনেকবার চেষ্টা করা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।" };

  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "আইডি/ইমেইল ও পাসওয়ার্ড দিন।" };

  const db = await supabaseServer();
  const { error } = await db.auth.signInWithPassword({ email: loginEmail(parsed.data.identifier), password: parsed.data.password });
  if (error) return { error: "আইডি বা পাসওয়ার্ড সঠিক নয়।" };

  const s = await getSession();
  if (!s) {
    await db.auth.signOut();
    return { error: "এই অ্যাকাউন্টটি সক্রিয় নয়। অফিসে যোগাযোগ করুন।" };
  }
  if (s.mustChangePassword) redirect("/account/password");
  const next = parsed.data.next;
  // Only allow same-site relative paths.
  redirect(next && /^\/(staff|portal)(\/|$)/.test(next) ? next : homeFor(s.role));
}

export async function logout() {
  const db = await supabaseServer();
  await db.auth.signOut();
  redirect("/login");
}
