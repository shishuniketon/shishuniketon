"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { searchPublishedByQuery, type SearchMatchSummary } from "@/lib/results/public";
import { getSystemConfig } from "@/lib/site/school-config";

const schema = z.object({
  sessionId: z.uuid(),
  exam: z.string().regex(/^(exam:[0-9a-f-]{36}|type:[A-Za-z/ -]{2,30})$/),
  classId: z.uuid(),
  sectionId: z.uuid().optional(),
  query: z.string().trim().min(1).max(80),
  studentCode: z.string().trim().max(40).optional(),
});

export interface SearchState {
  error?: string;
  matches?: SearchMatchSummary[];
}

export async function searchResult(_prev: SearchState, form: FormData): Promise<SearchState> {
  const en = form.get("lang") === "en";
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!rateLimit(`result:${ip}`, 20, 60_000)) {
    return { error: en ? "Too many attempts. Please wait a minute and try again." : "অনেকবার চেষ্টা করা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।" };
  }

  const bnToLatin = (v: FormDataEntryValue | null) =>
    String(v ?? "").replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
  const rawQuery = String(form.get("query") ?? form.get("roll") ?? "").trim();

  const parsed = schema.safeParse({
    sessionId: form.get("sessionId"),
    exam: form.get("exam"),
    classId: form.get("classId"),
    sectionId: String(form.get("sectionId") ?? "").trim() || undefined,
    query: rawQuery,
    studentCode: bnToLatin(form.get("studentCode")),
  });
  if (!parsed.success) {
    return {
      error: en
        ? "Please choose year, class, exam and enter a Roll, Student ID, or Name."
        : "সাল, শ্রেণি, পরীক্ষা বেছে রোল নম্বর, শিক্ষার্থী আইডি অথবা নাম লিখুন।",
    };
  }

  const [matches, cfg] = await Promise.all([searchPublishedByQuery(parsed.data), getSystemConfig()]);
  if (matches.length === 0) {
    return {
      error: en
        ? "Result not found. Either this exam is not published yet, or the year, class, exam, or search query did not match."
        : "ফলাফল পাওয়া যায়নি। হয় এই পরীক্ষার ফলাফল এখনো প্রকাশিত হয়নি, নয়তো সাল, শ্রেণি, পরীক্ষা বা তথ্য মেলেনি।",
    };
  }

  if (cfg.requireResultVerification) {
    const code = (parsed.data.studentCode || "").toLowerCase();
    const verified = matches.filter((m) => m.studentCode.toLowerCase() === code || m.studentCode.toLowerCase() === parsed.data.query.trim().toLowerCase());
    if (verified.length === 0) {
      return { error: en ? "Student ID did not match. Please enter the correct Student ID." : "শিক্ষার্থী আইডি মেলেনি। সঠিক আইডি নম্বর দিন।" };
    }
    redirect(`/results/${verified[0].examId}/${verified[0].token}`);
  }

  if (matches.length === 1) {
    redirect(`/results/${matches[0].examId}/${matches[0].token}`);
  }

  return { matches };
}
