"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getSession, homeFor } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

export interface PwState {
  error?: string;
}

const schema = z
  .object({ password: z.string().min(8).max(100), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"] });

export async function changePassword(_prev: PwState, form: FormData): Promise<PwState> {
  const s = await getSession();
  if (!s) redirect("/login");
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে এবং দুইবার একই হতে হবে।" };

  const db = await supabaseServer();
  const { error } = await db.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: "পাসওয়ার্ড পরিবর্তন করা যায়নি। অন্য একটি পাসওয়ার্ড চেষ্টা করুন।" };

  // Users cannot write profiles under RLS, so clear the flag with the service role for this user only.
  await supabaseAdmin().from("profiles").update({ must_change_password: false }).eq("id", s.userId);
  redirect(homeFor(s.role));
}
