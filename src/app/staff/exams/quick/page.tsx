export const instant = false;

import { PageHeader, panelCard } from "@/components/staff/ui";
import { requireRole, STAFF_ROLES } from "@/lib/auth/session";
import { loadQuickResultContext, type QuickLoadedContext } from "@/lib/services/quick-results";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { QuickResultClient } from "./quick-client";

export const metadata = { title: "দ্রুত রেজাল্ট ও লাইভ প্রকাশ" };

export default async function QuickResultPage() {
  await requireRole(STAFF_ROLES);
  const db = supabaseAdmin();
  const [{ data: sessions }, { data: classes }, { data: exams }] = await Promise.all([
    db.from("academic_sessions").select("id, name, is_current").eq("is_active", true).order("name", { ascending: false }),
    db.from("classes").select("id, name, name_bn").eq("is_active", true).order("display_order"),
    db.from("exams").select("id, name, name_bn, exam_type, session_id, status").order("created_at", { ascending: false }).limit(30),
  ]);

  const currentSessionId = sessions?.find((x) => x.is_current)?.id ?? sessions?.[0]?.id ?? "";
  const firstClassId = classes?.[0]?.id ?? "";
  const latestExamId = exams?.[0]?.id ?? "new";

  const initialCtx: QuickLoadedContext | null = currentSessionId
    ? firstClassId
      ? await loadQuickResultContext(db, {
          examId: latestExamId,
          sessionId: currentSessionId,
          classId: firstClassId,
        })
      : {
          examId: latestExamId,
          examAllowDecimal: false,
          examPassPercent: 33,
          classId: "new",
          sections: [],
          pickedSectionId: "none",
          columns: [],
          students: [],
          marks: {},
        }
    : null;

  const nm = (x?: { name: string; name_bn: string | null }) => x?.name_bn || x?.name || "";

  return (
    <main className="grid max-w-full gap-6">
      <PageHeader
        title="দ্রুত রেজাল্ট এন্ট্রি ও তাৎক্ষণিক লাইভ প্রকাশ"
        subtitle="অ্যাডমিন, সুপার অ্যাডমিন বা শিক্ষক — এখান থেকেই নিজের শ্রেণি ও শাখা অ্যাড করে, বিষয়/MCQ যোগ করে এবং রোল-নাম-নম্বর বসিয়ে বা Excel আপলোড করে ১ ক্লিকে ওয়েবসাইটে লাইভ প্রকাশ করুন।"
        steps={[
          "১. পরীক্ষা বাছুন (অথবা '+ নতুন পরীক্ষা তৈরি করুন'), শিক্ষাবর্ষ, শ্রেণি ও শাখা (দরকার না হলে 'আলাদা শাখা নেই') নির্বাচন করুন।",
          "২. এক ক্লিকে বিষয় ও MCQ/CQ কলাম যোগ করুন, অথবা নিজের তৈরি কাস্টম বিষয় লিখুন।",
          "৩. হাতে নম্বর বসান অথবা Excel/CSV আপলোড করে ‘সংরক্ষণ ও লাইভ প্রকাশ’ চাপুন — শুধু আপনার অ্যাড করা শ্রেণি ও শাখাই ওয়েবসাইটে দেখাবে!",
        ]}
        backHref="/staff/exams"
        backLabel="পরীক্ষা তালিকা"
      />

      {!initialCtx ? (
        <p className={panelCard}>
          প্রথমে <a href="/staff/setup/classes" className="font-bold underline">শিক্ষাবর্ষ</a> থেকে কমপক্ষে একটি শিক্ষাবর্ষ তৈরি করুন।
        </p>
      ) : (
        <QuickResultClient
          sessions={(sessions ?? []).map((s) => ({ id: s.id as string, name: s.name as string }))}
          defaultSessionId={currentSessionId}
          classes={(classes ?? []).map((c) => ({ id: c.id as string, name: nm(c) }))}
          exams={(exams ?? []).map((e) => ({
            id: e.id as string,
            name: e.name_bn || e.name,
            type: e.exam_type as string,
            sessionId: e.session_id as string,
            status: e.status as string,
          }))}
          initialContext={initialCtx}
        />
      )}
    </main>
  );
}
