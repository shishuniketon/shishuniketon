import { connection } from "next/server";
import { supabasePublic } from "@/lib/supabase/public";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Plain-text body of a published CMS page, or null. Never throws. */
export async function getPageBody(slug: string): Promise<{ title: string; body: string } | null> {
  try {
    const { data, error } = await supabasePublic().from("pages").select("title, body_html").eq("slug", slug).eq("status", "published").maybeSingle();
    return error || !data ? null : { title: data.title, body: data.body_html };
  } catch {
    return null;
  }
}

export interface AcademicClass {
  id: string;
  name: string;
  name_bn: string | null;
  eval_type: "gpa" | "marks" | "comment";
  display_order: number;
}

export interface AcademicGroup {
  id: string;
  name: string;
  name_bn: string | null;
}

export interface AcademicSubject {
  id: string;
  class_id: string;
  group_id: string | null;
  name: string;
  name_bn: string | null;
  code: string | null;
  is_optional: boolean;
  display_order: number;
}

export interface AcademicSection {
  id: string;
  class_id: string;
  name: string;
  name_bn: string | null;
}

async function safeQuery<T>(run: () => PromiseLike<{ data: unknown; error: unknown }>, fallback: T): Promise<T> {
  try {
    const res = await run();
    return res.error || !res.data ? fallback : (res.data as T);
  } catch {
    return fallback;
  }
}

/** Class, group, section and subject structure — public facts about the school's curriculum. */
export async function getAcademicStructure() {
  const db = supabaseAdmin();
  const [classes, groups, subjects, sections] = await Promise.all([
    safeQuery(() => db.from("classes").select("id, name, name_bn, eval_type, display_order").eq("is_active", true).order("display_order"), [] as AcademicClass[]),
    safeQuery(() => db.from("groups").select("id, name, name_bn").eq("is_active", true).order("name"), [] as AcademicGroup[]),
    safeQuery(() => db.from("subjects").select("id, class_id, group_id, name, name_bn, code, is_optional, display_order").eq("is_active", true).order("display_order"), [] as AcademicSubject[]),
    safeQuery(() => db.from("sections").select("id, class_id, name, name_bn").eq("is_active", true).order("name"), [] as AcademicSection[]),
  ]);
  return { classes, groups, subjects, sections };
}

export async function getOpenAdmission() {
  await connection(); // depends on today's date
  try {
    const today = new Date().toISOString().slice(0, 10);
    const { data } = await supabasePublic().from("admission_cycles").select("id, name, opens_on, closes_on, fee, rules").eq("is_active", true).lte("opens_on", today).gte("closes_on", today).order("closes_on").limit(1);
    return data?.[0] ?? null;
  } catch {
    return null;
  }
}
