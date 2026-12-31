"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { siteUrl } from "@/lib/school";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServer } from "@/lib/supabase/server";

export interface ForgotState {
  status?: "sent" | "invalid" | "limited" | "not_found" | "failed";
}

const schema = z.object({ email: z.string().trim().toLowerCase().email().max(200) });

/**
 * Sends a reset email only when an active account uses this address.
 * An unknown address gets a clear "not registered" reply. That reveals which emails have accounts,
 * so the per-IP rate limit above stays in place to slow anyone probing for addresses.
 */
export async function requestReset(_prev: ForgotState, form: FormData): Promise<ForgotState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!rateLimit(`forgot:${ip}`, 5, 10 * 60_000)) return { status: "limited" };

  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "invalid" };

  // ilike is case-insensitive; escape its wildcards so "_" and "%" in an address match literally.
  const pattern = parsed.data.email.replace(/[\\%_]/g, (ch) => `\\${ch}`);
  const { data: profile, error: lookupError } = await supabaseAdmin().from("profiles").select("id").ilike("email", pattern).eq("is_active", true).limit(1).maybeSingle();
  if (lookupError) return { status: "failed" };
  if (!profile) return { status: "not_found" };

  const db = await supabaseServer();
  const { error } = await db.auth.resetPasswordForEmail(parsed.data.email, { redirectTo: `${siteUrl()}/reset-password` });
  return { status: error ? "failed" : "sent" };
}
