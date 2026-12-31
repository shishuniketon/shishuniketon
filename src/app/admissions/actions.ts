"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { lookupAdmissionStatus, submitAdmissionApplication } from "@/lib/services/admissions";
import { ServiceError } from "@/lib/services/util";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface ApplyState {
  error?: string;
  applicationNo?: string;
  statusToken?: string;
  isDuplicate?: boolean;
}

export interface LookupState {
  error?: string;
  result?: {
    applicationNo: string;
    name: string;
    className: string;
    cycleName: string;
    status: string;
  };
}

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function applyAdmissionAction(_p: ApplyState, f: FormData): Promise<ApplyState> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!rateLimit(`apply:${ip}`, 10, 60_000)) {
    return { error: "অনেকবার চেষ্টা করা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।" };
  }
  try {
    const res = await submitAdmissionApplication(supabaseAdmin(), {
      cycleId: z.uuid().parse(text(f, "cycleId")),
      classId: z.uuid().parse(text(f, "classId")),
      studentName: z.string().min(2).max(120).parse(text(f, "studentName")),
      studentNameBn: text(f, "studentNameBn") || undefined,
      dateOfBirth: text(f, "dob") || undefined,
      gender: text(f, "gender") || undefined,
      birthRegNo: text(f, "birthRegNo") || undefined,
      fatherName: text(f, "fatherName") || undefined,
      motherName: text(f, "motherName") || undefined,
      fatherOccupation: text(f, "fatherOccupation") || undefined,
      motherOccupation: text(f, "motherOccupation") || undefined,
      phone: z.string().min(6).max(20).parse(text(f, "phone")),
      whatsapp: text(f, "whatsapp") || undefined,
      email: text(f, "email") || undefined,
      address: text(f, "address") || undefined,
      previousSchool: text(f, "previousSchool") || undefined,
      photoPath: text(f, "photoPath") || undefined,
      birthCertPath: text(f, "birthCertPath") || undefined,
    });
    return { applicationNo: res.applicationNo, statusToken: res.statusToken, isDuplicate: res.isDuplicate };
  } catch (e) {
    if (e instanceof ServiceError) return { error: e.message };
    if (e instanceof z.ZodError) return { error: "আবেদন ফর্মের আবশ্যিক ঘরগুলো সঠিকভাবে পূরণ করুন।" };
    return { error: "আবেদন জমা দেওয়া যায়নি। আবার চেষ্টা করুন।" };
  }
}

export async function checkAdmissionStatusAction(_p: LookupState, f: FormData): Promise<LookupState> {
  const q = text(f, "query");
  if (!q) return { error: "আবেদন নম্বর লিখুন।" };
  try {
    const data = (await lookupAdmissionStatus(supabaseAdmin(), q)) as unknown as {
      application_no: string;
      student_name: string;
      student_name_bn: string | null;
      status: string;
      classes: { name: string; name_bn: string | null } | null;
      admission_cycles: { name: string } | null;
    } | null;
    if (!data) return { error: "এই নম্বরের কোনো আবেদন পাওয়া যায়নি।" };
    return {
      result: {
        applicationNo: data.application_no,
        name: data.student_name_bn || data.student_name,
        className: data.classes?.name_bn || data.classes?.name || "",
        cycleName: data.admission_cycles?.name || "",
        status: data.status,
      },
    };
  } catch {
    return { error: "তথ্য খোঁজা যায়নি। পরে আবার চেষ্টা করুন।" };
  }
}
