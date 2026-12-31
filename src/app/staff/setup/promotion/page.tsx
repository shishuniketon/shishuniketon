export const instant = false;

import { ActionForm, Field, inputCls } from "@/components/action-form";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { promoteStudentsAction } from "../../super-actions";

export const metadata = { title: "বছর শেষে শ্রেণি উত্তীর্ণ (প্রমোশন)" };

export default async function PromotionPage({ searchParams }: PageProps<"/staff/setup/promotion">) {
  await requireRole(ADMIN_ROLES);
  const q = await searchParams;
  const db = supabaseAdmin();

  const [{ data: sessions }, { data: classes }, { data: sections }, { data: groups }] = await Promise.all([
    db.from("academic_sessions").select("id, name, is_current").eq("is_active", true).order("name", { ascending: false }),
    db.from("classes").select("id, name, name_bn").eq("is_active", true).order("display_order"),
    db.from("sections").select("id, name, name_bn, class_id").eq("is_active", true).order("name"),
    db.from("groups").select("id, name, name_bn").eq("is_active", true),
  ]);

  const fromSession = typeof q.fromSession === "string" ? q.fromSession : (sessions?.find((s) => s.is_current)?.id ?? sessions?.[0]?.id ?? "");
  const fromSection = typeof q.fromSection === "string" ? q.fromSection : "";

  type Candidate = {
    id: string;
    student_id: string;
    roll: number;
    students: { name: string; name_bn: string | null; student_code: string };
    results: { status: string; gpa: number | null; class_position: number | null; exams: { exam_type: string } | null }[];
  };

  let candidates: Candidate[] = [];
  if (fromSession && fromSection) {
    const { data } = await db
      .from("enrollments")
      .select("id, student_id, roll, students ( name, name_bn, student_code ), results ( status, gpa, class_position, exams ( exam_type ) )")
      .eq("session_id", fromSession)
      .eq("section_id", fromSection)
      .eq("is_active", true)
      .order("roll");
    candidates = ((data ?? []) as unknown as Candidate[]).sort((a, b) => a.roll - b.roll);
  }

  const nm = (x?: { name: string; name_bn: string | null }) => x?.name_bn || x?.name || "";
  const statusText = (c: Candidate) => {
    const r = c.results?.[0];
    if (!r) return "ফলাফল নেই";
    if (r.status === "pass") return `উত্তীর্ণ${r.gpa != null ? ` (GPA ${r.gpa.toFixed(2)})` : ""}`;
    if (r.status === "fail") return "অনুত্তীর্ণ";
    return r.status;
  };

  return (
    <main className="grid max-w-5xl gap-8">
      <PageHeader
        title="বছর শেষে শ্রেণি উত্তীর্ণ (Class Promotion)"
        subtitle="নতুন শিক্ষাবর্ষ শুরু হলে এক শ্রেণির শিক্ষার্থীদের নতুন রোল নম্বরসহ পরবর্তী শ্রেণিতে (অথবা অনুত্তীর্ণদের একই শ্রেণিতে) উত্তীর্ণ করুন।"
        steps={[
          "১. প্রথমে পুরনো শিক্ষাবর্ষ ও শ্রেণি-শাখা বেছে ‘শিক্ষার্থী দেখুন’ চাপুন।",
          "২. তালিকা এলে দেখুন কে উত্তীর্ণ হয়েছে আর কে অনুত্তীর্ণ। যাদের উত্তীর্ণ করতে চান তাদের পাশে টিক রেখে নতুন রোল নম্বর দিন।",
          "৩. নতুন শিক্ষাবর্ষ ও পরের শ্রেণি-শাখা বেছে ‘উত্তীর্ণ করুন’ চাপুন।",
        ]}
        backHref="/staff/setup/students"
        backLabel="শিক্ষার্থী ব্যবস্থাপনা"
      />

      <section className={panelCard}>
        <h2 className="text-base font-extrabold">ধাপ ১: কোন শ্রেণি থেকে উত্তীর্ণ করবেন?</h2>
        <form className="mt-3 flex flex-wrap items-end gap-3">
          <Field label="বর্তমান / পুরনো শিক্ষাবর্ষ">
            <select name="fromSession" defaultValue={fromSession} required className={inputCls}>
              {sessions?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="বর্তমান শ্রেণি ও শাখা">
            <select name="fromSection" defaultValue={fromSection} required className={inputCls}>
              <option value="">বেছে নিন</option>
              {sections?.map((s) => <option key={s.id} value={s.id}>{nm(classes?.find((c) => c.id === s.class_id))} · {nm(s)}</option>)}
            </select>
          </Field>
          <button className="h-10 rounded-lg bg-[#111111] px-5 text-sm font-bold text-[#F2C230]">শিক্ষার্থী দেখুন</button>
        </form>
      </section>

      {fromSection && (
        <section className={panelCard}>
          <h2 className="text-base font-extrabold">ধাপ ২: লক্ষ্য শ্রেণি ও নতুন রোল ঠিক করুন ({candidates.length} জন)</h2>
          {candidates.length === 0 ? (
            <p className="mt-3 text-sm text-muted">এই শিক্ষাবর্ষ ও শাখায় কোনো সক্রিয় শিক্ষার্থী নেই।</p>
          ) : (
            <ActionForm action={promoteStudentsAction} submit="নির্বাচিত শিক্ষার্থীদের উত্তীর্ণ করুন" className="mt-4 grid gap-4">
              <div className="grid gap-3 rounded-xl border border-[#E8D49A] bg-white p-4 sm:grid-cols-3">
                <Field label="নতুন শিক্ষাবর্ষ (Target Session)">
                  <select name="targetSessionId" required className={inputCls}>
                    {sessions?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </Field>
                <Field label="নতুন শ্রেণি ও শাখা">
                  <select name="targetSectionId" required className={inputCls}>
                    {sections?.map((s) => <option key={s.id} value={s.id}>{nm(classes?.find((c) => c.id === s.class_id))} · {nm(s)}</option>)}
                  </select>
                </Field>
                <Field label="বিভাগ (যদি প্রযোজ্য হয়)">
                  <select name="targetGroupId" className={inputCls}><option value="">নেই</option>{groups?.map((g) => <option key={g.id} value={g.id}>{nm(g)}</option>)}</select>
                </Field>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full bg-white text-sm">
                  <thead>
                    <tr>
                      <th className="border p-2 text-left">উত্তীর্ণ?</th>
                      <th className="border p-2 text-left">আগের রোল</th>
                      <th className="border p-2 text-left">নাম ও আইডি</th>
                      <th className="border p-2 text-left">সর্বশেষ ফলাফল</th>
                      <th className="border p-2 text-left">নতুন রোল নম্বর</th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidates.map((c, idx) => {
                      const failed = c.results?.[0]?.status === "fail";
                      return (
                        <tr key={c.student_id}>
                          <td className="border p-2">
                            <input type="checkbox" name="promote" value={c.student_id} defaultChecked={!failed} className="h-5 w-5" />
                          </td>
                          <td className="border p-2">{c.roll}</td>
                          <td className="border p-2 font-bold">
                            {c.students.name_bn || c.students.name}
                            <span className="ml-2 text-xs font-normal text-muted">({c.students.student_code})</span>
                          </td>
                          <td className={`border p-2 font-semibold ${failed ? "text-danger" : "text-[#8A6410]"}`}>{statusText(c)}</td>
                          <td className="border p-2">
                            <input name={`roll_${c.student_id}`} type="number" min="1" defaultValue={idx + 1} className="h-9 w-24 border border-[#D9C58F] px-2" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </ActionForm>
          )}
        </section>
      )}
    </main>
  );
}
