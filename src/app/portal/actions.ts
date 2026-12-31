"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/components/action-form";
import { requireRole } from "@/lib/auth/session";
import { fileRequest } from "@/lib/services/requests";
import { ServiceError } from "@/lib/services/util";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function portalLeaveRequestAction(_p: ActionState, f: FormData): Promise<ActionState> {
  const s = await requireRole(["student", "guardian"]);
  try {
    const studentName = String(f.get("studentName") ?? "").trim();
    const dates = String(f.get("dates") ?? "").trim();
    const reason = z.string().min(3).max(500).parse(String(f.get("reason") ?? "").trim());
    await fileRequest(supabaseAdmin(), {
      userId: s.userId,
      role: s.role,
      type: "leave",
      reason: `${studentName ? `${studentName}: ` : ""}${dates ? `(${dates}) ` : ""}${reason}`,
    });
    revalidatePath("/portal");
    return { ok: "ছুটির আবেদন বিদ্যালয়ে পাঠানো হয়েছে।" };
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.message };
    return { error: "আবেদন পাঠানো যায়নি। কারণ সঠিকভাবে লিখুন।" };
  }
}
