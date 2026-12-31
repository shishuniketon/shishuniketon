import "server-only";
import { cacheLife } from "next/cache";
import { SCHOOL } from "@/lib/school";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { TieBreaker } from "@/lib/grading/types";

export interface SystemConfig {
  schoolNameBn: string;
  schoolNameEn: string;
  eiin: string;
  addressBn: string;
  addressEn: string;
  phones: string[];
  email: string;
  copyright: string;
  watermarkText?: string;
  headSignatureUrl?: string;
  classTeacherSignatureUrl?: string;
  headSignatureLabel: string;
  classTeacherSignatureLabel: string;
  requireResultVerification: boolean;
  withholdResultOnFeeDue: boolean;
  defaultPassPercent: number;
  defaultAllowDecimal: boolean;
  defaultFourthSubject: boolean;
  tieBreakerOrder: "marks_gpa_roll" | "gpa_marks_roll";
}

export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  schoolNameBn: SCHOOL.name,
  schoolNameEn: SCHOOL.nameEn,
  eiin: SCHOOL.eiin,
  addressBn: "তারাগঞ্জ উপজেলা, রংপুর",
  addressEn: "Taragonj Upazila, Rangpur",
  phones: [...SCHOOL.phones],
  email: SCHOOL.email,
  copyright: `${SCHOOL.name}। সর্বস্বত্ব সংরক্ষিত।`,
  headSignatureLabel: "প্রধান শিক্ষক",
  classTeacherSignatureLabel: "শ্রেণি শিক্ষক",
  requireResultVerification: false,
  withholdResultOnFeeDue: false,
  defaultPassPercent: 33,
  defaultAllowDecimal: false,
  defaultFourthSubject: true,
  tieBreakerOrder: "marks_gpa_roll",
};

export function tieBreakersFor(order: SystemConfig["tieBreakerOrder"]): TieBreaker[] {
  return order === "gpa_marks_roll" ? ["gpa", "total", "roll"] : ["total", "gpa", "roll"];
}

/** Reads system-wide school configuration from system_settings, falling back cleanly if table isn't created yet. */
export const getSystemConfig = async (): Promise<SystemConfig> => {
  "use cache";
  cacheLife("minutes");
  try {
    const { data, error } = await supabaseAdmin().from("system_settings").select("value").eq("key", "config").maybeSingle();
    if (error || !data?.value) return DEFAULT_SYSTEM_CONFIG;
    const v = data.value as Partial<SystemConfig>;
    return {
      ...DEFAULT_SYSTEM_CONFIG,
      ...v,
      phones: Array.isArray(v.phones) && v.phones.length > 0 ? v.phones : DEFAULT_SYSTEM_CONFIG.phones,
    };
  } catch {
    return DEFAULT_SYSTEM_CONFIG;
  }
};

export interface FooterLink {
  id: string;
  grp: string;
  label: string;
  url: string | null;
}

export async function getPublishedFooterItems(): Promise<FooterLink[]> {
  try {
    const { data, error } = await supabaseAdmin()
      .from("footer_items")
      .select("id, grp, label, url")
      .eq("status", "published")
      .order("position");
    return error || !data ? [] : (data as FooterLink[]);
  } catch {
    return [];
  }
}

export interface DbModuleStatus {
  operationsReady: boolean;
  superAdminReady: boolean;
  missingTables: string[];
}

/** Checks if migrations 0003 and 0004 are applied so the staff panel can guide Super Admin if SQL still needs running. */
export async function checkDbModules(): Promise<DbModuleStatus> {
  const db = supabaseAdmin();
  const checks: [string, "ops" | "super"][] = [
    ["site_settings", "ops"],
    ["notices", "ops"],
    ["admission_cycles", "ops"],
    ["fee_structures", "ops"],
    ["routines", "super"],
    ["system_settings", "super"],
    ["salary_payments", "super"],
  ];
  const missing: string[] = [];
  let opsOk = true;
  let superOk = true;

  await Promise.all(
    checks.map(async ([table, group]) => {
      try {
        const { error } = await db.from(table).select("*").limit(1);
        if (error) {
          missing.push(table);
          if (group === "ops") opsOk = false;
          else superOk = false;
        }
      } catch {
        missing.push(table);
        if (group === "ops") opsOk = false;
        else superOk = false;
      }
    }),
  );

  return { operationsReady: opsOk, superAdminReady: superOk, missingTables: missing };
}
