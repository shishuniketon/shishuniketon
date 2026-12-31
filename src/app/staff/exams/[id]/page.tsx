export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { goldCard, Meter, Pipeline, StatusPill } from "@/components/result-ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { renderTemplate, whatsappLink } from "@/lib/messaging/whatsapp";
import { siteUrl } from "@/lib/school";
import { examAnalytics, examProgress, pendingTeacherReminders } from "@/lib/services/workflow";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { examTransition } from "../../actions";

const bn = (n: number | string) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

function Op({ examId, op, label, extra }: { examId: string; op: string; label: string; extra?: React.ReactNode }) {
  return (
    <form action={examTransition} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="examId" value={examId} />
      <input type="hidden" name="op" value={op} />
      {extra}
      <button className="h-11 rounded-lg bg-[#111111] px-5 text-sm font-bold text-[#F2C230] shadow-sm hover:bg-[#2B2A25]">{label}</button>
    </form>
  );
}

const STEP_HELP: Record<string, string> = {
  draft: "পরীক্ষাটি এখন খসড়া অবস্থায় আছে। শিক্ষকদের নম্বর তোলার সুযোগ দিতে ‘নম্বর সংগ্রহ শুরু করুন’ বোতামে চাপ দিন।",
  mark_collection: "এখন শিক্ষকরা অনলাইন টেবিলে বা Excel ফাইলে নম্বর তুলতে ও জমা দিতে পারবেন। সব বিষয় ‘জমা’ হলে ‘পর্যালোচনায় পাঠান’ চাপুন।",
  review: "সব বিষয়ের নম্বর জমা হয়েছে। এখন ‘অনুমোদন ও ফলাফল গণনা’ বোতামে চাপ দিলে জিপিএ ও মেধাতালিকা হিসাব হয়ে যাবে।",
  approved: "ফলাফল গণনা সম্পন্ন হয়েছে (শিক্ষার্থী/অভিভাবক এখনো দেখেননি)। টেবুলেশন শিট দেখে নিশ্চিত হয়ে ‘ফলাফল প্রকাশ করুন’ চাপুন।",
  published: "ফলাফল প্রকাশিত হয়েছে! শিক্ষার্থী, অভিভাবক ও পাবলিক পোর্টালে এখন মার্কশিট দেখা যাচ্ছে।",
};

export default async function ExamAdminPage({ params, searchParams }: PageProps<"/staff/exams/[id]">) {
  await requireRole(ADMIN_ROLES);
  const { id } = await params;
  const { error, ok } = await searchParams;
  const db = supabaseAdmin();
  const { data: exam } = await db.from("exams").select("id, name, name_bn, status").eq("id", id).maybeSingle();
  if (!exam) notFound();

  const [progress, reminders, analytics] = await Promise.all([
    exam.status === "draft" ? Promise.resolve([]) : examProgress(db, id),
    exam.status === "mark_collection" ? pendingTeacherReminders(db, id).catch(() => []) : Promise.resolve([]),
    exam.status === "approved" || exam.status === "published" ? examAnalytics(db, id).catch(() => null) : Promise.resolve(null),
  ]);

  const { data: problems } = await db
    .from("results")
    .select("enrollment_id, status, enrollments ( roll, section_id, students ( name, name_bn ) )")
    .eq("exam_id", id)
    .in("status", ["incomplete", "withheld"]);

  // Published exam WhatsApp messages for guardians
  let waResults: { roll: number; name: string; className: string; gpa: string; link: string }[] = [];
  if (exam.status === "published") {
    const { data: pubRows } = await db
      .from("results")
      .select("gpa, status, verify_token, enrollments ( roll, classes ( name_bn, name ), students ( name, name_bn, student_guardians ( guardians ( whatsapp, phone ) ) ) )")
      .eq("exam_id", id)
      .eq("is_published", true)
      .in("status", ["pass", "fail"])
      .limit(200);
    const tplRow = await db.from("message_templates").select("body").eq("key", "result").maybeSingle().then((r) => r.data, () => null);
    const tpl = tplRow?.body ?? "আসসালামু আলাইকুম। {student_name} (শ্রেণি {class}, রোল {roll}) এর {exam} এর ফলাফল প্রকাশিত হয়েছে। জিপিএ: {gpa}। বিস্তারিত: {link}";
    for (const row of (pubRows ?? []) as unknown as {
      gpa: number | null;
      status: string;
      verify_token: string;
      enrollments: {
        roll: number;
        classes: { name: string; name_bn: string | null };
        students: { name: string; name_bn: string | null; student_guardians: { guardians: { whatsapp: string | null; phone: string | null } }[] };
      };
    }[]) {
      const g = row.enrollments.students.student_guardians?.[0]?.guardians;
      const phone = g?.whatsapp || g?.phone;
      if (!phone) continue;
      const stuName = row.enrollments.students.name_bn || row.enrollments.students.name;
      const clsName = row.enrollments.classes.name_bn || row.enrollments.classes.name;
      const msg = renderTemplate(tpl, {
        student_name: stuName,
        class: clsName,
        roll: row.enrollments.roll,
        exam: exam.name_bn || exam.name,
        gpa: row.status === "fail" ? "অনুত্তীর্ণ" : row.gpa != null ? row.gpa.toFixed(2) : "—",
        link: `${siteUrl()}/results/${id}/${row.verify_token}`,
      });
      const link = whatsappLink(phone, msg);
      if (link) waResults.push({ roll: row.enrollments.roll, name: stuName, className: clsName, gpa: row.status === "fail" ? "অনুত্তীর্ণ" : row.gpa?.toFixed(2) ?? "—", link });
    }
    waResults = waResults.sort((a, b) => a.roll - b.roll);
  }

  return (
    <main className="grid max-w-5xl gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/staff/exams" className="text-sm font-bold text-[#6B4E0E] underline">← পরীক্ষা তালিকা</Link>
          <h1 className="mt-1 text-2xl font-extrabold">{exam.name_bn || exam.name}</h1>
          <div className="mt-3"><Pipeline status={exam.status} /></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/staff/exams/${id}/grid`} className="rounded-lg bg-[#111111] px-4 py-2 text-sm font-bold text-[#F2C230]">
            {exam.status === "mark_collection" ? "অনলাইন নম্বর টেবিল" : "নম্বর যোগ / সংশোধন করুন"}
          </Link>
          <Link href={`/staff/exams/${id}/entry`} className="rounded-lg border border-[#C8961E] bg-white px-4 py-2 text-sm font-bold">
            Excel / CSV আপলোড
          </Link>
        </div>
      </div>

      <p className="rounded-xl border border-[#D9B25A] bg-[#FBE9B0]/60 p-3.5 text-sm font-medium text-[#2B2A25]">
        <strong>বর্তমান ধাপ নির্দেশনা:</strong> {STEP_HELP[exam.status]}
      </p>

      {typeof error === "string" && <p role="alert" className="rounded-xl border-2 border-danger bg-[#FBEDED] p-3 text-sm font-bold text-danger">{error}</p>}
      {typeof ok === "string" && <p role="status" className="rounded-xl border border-[#C8961E] bg-[#FDF9EC] p-3 text-sm font-bold text-[#8A6410]">{ok}</p>}

      {progress.length > 0 && (
        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            { k: "মোট বিষয়-শাখা", v: progress.length },
            { k: "জমা / অনুমোদিত", v: progress.filter((p) => p.status === "submitted" || p.status === "approved").length },
            { k: "বাকি", v: progress.filter((p) => p.status === "pending" || p.status === "draft").length },
            { k: "নম্বর নেই (নিশ্চিত)", v: progress.reduce((n, p) => n + p.confirmedMissing, 0), bad: true },
          ].map((c) => (
            <div key={c.k} className={`${goldCard} p-4`}>
              <p className="text-sm text-muted">{c.k}</p>
              <p className={`mt-1 text-3xl font-extrabold ${c.bad && c.v > 0 ? "text-danger" : ""}`}>{bn(c.v)}</p>
            </div>
          ))}
        </section>
      )}

      <section className={`${goldCard} flex flex-wrap items-center gap-4 p-5`}>
        {exam.status === "draft" && <Op examId={id} op="open" label="১. নম্বর সংগ্রহ শুরু করুন" />}
        {exam.status === "mark_collection" && (
          <>
            <Op examId={id} op="review" label="২. পর্যালোচনায় পাঠান (সব বিষয় জমা হলে)" />
            {reminders.length > 0 && <Op examId={id} op="remind" label={`বাকি ${bn(reminders.length)} শিক্ষককে ইন-অ্যাপ রিমাইন্ডার পাঠান`} />}
          </>
        )}
        {exam.status === "review" && (
          <Op examId={id} op="approve" label="৩. অনুমোদন ও ফলাফল গণনা" extra={<label className="text-sm font-semibold"><input type="checkbox" name="fourth" value="off" /> ৪র্থ বিষয়ের পয়েন্ট যোগ করবেন না</label>} />
        )}
        {exam.status === "approved" && (
          <Op examId={id} op="publish" label="৪. ফলাফল প্রকাশ করুন" extra={<label className="text-sm font-semibold"><input type="checkbox" name="allowIncomplete" /> অসম্পূর্ণ ফলাফলসহ প্রকাশ</label>} />
        )}
        {(exam.status === "approved" || exam.status === "published") && (
          <>
            <Link href={`/staff/exams/${id}/tabulation`} className="h-11 rounded-lg border-2 border-[#111111] bg-white px-5 text-sm font-bold leading-[2.5rem] hover:bg-[#F2DA94]">টেবুলেশন শিট</Link>
            <Link href={`/staff/exams/${id}/marksheets`} className="h-11 rounded-lg border-2 border-[#C8961E] bg-white px-5 text-sm font-bold leading-[2.5rem] hover:bg-[#F2DA94]">সব মার্কশিট একসাথে প্রিন্ট</Link>
          </>
        )}
        {exam.status === "published" && <p className="text-sm font-bold text-[#8A6410]">ফলাফল প্রকাশিত হয়েছে। <Link className="underline" href="/results">পাবলিক রেজাল্ট পেজ দেখুন →</Link></p>}
      </section>

      {/* 1-click teacher reminders */}
      {reminders.length > 0 && (
        <section className="rounded-2xl border border-[#D9B25A] bg-[#FDF9EC] p-5">
          <h2 className="font-extrabold">বাকি থাকা শিক্ষকদের WhatsApp রিমাইন্ডার পাঠান</h2>
          <ul className="mt-3 grid gap-2 text-sm">
            {reminders.map((r) => {
              const wa = whatsappLink(r.phone, r.message);
              return (
                <li key={r.profileId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8D49A] bg-white p-3">
                  <div>
                    <strong>{r.name}</strong>
                    <p className="text-xs text-muted">বাকি বিষয়: {r.items.join(", ")}</p>
                  </div>
                  {wa ? (
                    <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#111111] px-3 py-1.5 text-xs font-bold text-[#F2C230]">
                      WhatsApp রিমাইন্ডার
                    </a>
                  ) : (
                    <span className="text-xs text-muted">মোবাইল নম্বর দেওয়া নেই</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Incomplete / Withheld resolution */}
      {problems && problems.length > 0 && (
        <section className="rounded-2xl border-2 border-danger bg-[#FDF9EC] p-5">
          <h2 className="text-lg font-extrabold text-danger">অসম্পূর্ণ / স্থগিত ফলাফল সমাধান করুন</h2>
          <p className="mt-1 text-xs text-[#4A4535]">ফলাফল প্রকাশের আগে প্রতিটির জন্য সিদ্ধান্ত নিন: নম্বর দিন, অনুপস্থিত ধরুন, অথবা ফলাফল স্থগিত রাখুন।</p>
          <table className="mt-3 w-full border-collapse bg-white text-sm">
            <thead>
              <tr>
                <th className="border border-line p-2 text-left">রোল</th>
                <th className="border border-line p-2 text-left">নাম</th>
                <th className="border border-line p-2 text-left">অবস্থা</th>
                <th className="border border-line p-2 text-left">সমাধানের উপায়</th>
              </tr>
            </thead>
            <tbody>
              {problems.map((p) => {
                const e = p.enrollments as unknown as { roll: number; section_id: string; students: { name: string; name_bn: string | null } };
                return (
                  <tr key={p.enrollment_id}>
                    <td className="border border-line p-2 font-bold">{bn(e.roll)}</td>
                    <td className="border border-line p-2 font-semibold">{e.students.name_bn || e.students.name}</td>
                    <td className="border border-line p-2 font-bold text-danger">{p.status === "withheld" ? "স্থগিত" : "অসম্পূর্ণ"}</td>
                    <td className="border border-line p-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <Link href={`/staff/exams/${id}/grid?section=${e.section_id}`} className="font-bold text-[#6B4E0E] underline">নম্বর বসান</Link>
                        {p.status === "incomplete" && (
                          <form action={examTransition}>
                            <input type="hidden" name="examId" value={id} />
                            <input type="hidden" name="enrollmentId" value={p.enrollment_id} />
                            <button name="op" value="absent" className="font-bold underline">অনুপস্থিত ধরুন</button>
                          </form>
                        )}
                        <form action={examTransition}>
                          <input type="hidden" name="examId" value={id} />
                          <input type="hidden" name="enrollmentId" value={p.enrollment_id} />
                          <button name="op" value={p.status === "withheld" ? "unwithhold" : "withhold"} className="font-bold text-danger underline">
                            {p.status === "withheld" ? "স্থগিত তুলে নিন" : "ফলাফল স্থগিত করুন"}
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* Analytics */}
      {analytics && analytics.total > 0 && (
        <section className="rounded-2xl border border-[#D9B25A] bg-[#FDF9EC] p-5">
          <h2 className="text-lg font-extrabold">ফলাফল বিশ্লেষণ (Analytics)</h2>
          <p className="mt-1 text-sm text-[#4A4535]">
            মোট: <b>{bn(analytics.total)}</b> · উত্তীর্ণ: <b>{bn(analytics.pass)}</b> · অনুত্তীর্ণ: <b className="text-danger">{bn(analytics.fail)}</b> · পাসের হার: <b>{bn(analytics.passRate)}%</b>
          </p>
          {analytics.subjects.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full bg-white text-sm">
                <thead>
                  <tr>
                    <th className="border p-2 text-left">বিষয় (কম পাস থেকে শুরু)</th>
                    <th className="border p-2 text-center">পরীক্ষার্থী</th>
                    <th className="border p-2 text-center">পাসের হার</th>
                    <th className="border p-2 text-center">গড় নম্বর (%)</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.subjects.map((sub) => (
                    <tr key={sub.name}>
                      <td className="border p-2 font-bold">{sub.name}</td>
                      <td className="border p-2 text-center">{bn(sub.students)}</td>
                      <td className={`border p-2 text-center font-bold ${sub.passRate < 60 ? "text-danger" : "text-[#8A6410]"}`}>{bn(sub.passRate)}%</td>
                      <td className="border p-2 text-center">{bn(sub.avgPercent)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Published Guardian WhatsApp results */}
      {waResults.length > 0 && (
        <details className="rounded-2xl border border-[#D9B25A] bg-[#FDF9EC] p-5">
          <summary className="cursor-pointer font-extrabold text-[#111111]">অভিভাবকদের WhatsApp-এ ফলাফল পাঠান ({bn(waResults.length)} জন)</summary>
          <ul className="mt-3 grid gap-2 text-sm">
            {waResults.map((w) => (
              <li key={`${w.className}-${w.roll}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E8D49A] bg-white p-2.5">
                <span>রোল {bn(w.roll)} · <b>{w.name}</b> ({w.className}) · জিপিএ: <b>{w.gpa}</b></span>
                <a href={w.link} target="_blank" rel="noopener noreferrer" className="rounded bg-[#111111] px-3 py-1 text-xs font-bold text-[#F2C230]">WhatsApp-এ পাঠান</a>
              </li>
            ))}
          </ul>
        </details>
      )}

      {progress.length > 0 && (
        <section>
          <h2 className="text-lg font-extrabold">অগ্রগতি <span className="text-sm font-normal text-muted">বিষয় ও শাখা অনুযায়ী</span></h2>
          <table className="mt-2 w-full border-collapse bg-[#FDF9EC] text-sm">
            <thead><tr>{["শ্রেণি", "শাখা", "বিষয়", "অবস্থা", "এন্ট্রি", "নম্বর নেই", ""].map((h) => <th key={h} className="border border-line p-2 text-left">{h}</th>)}</tr></thead>
            <tbody>
              {progress.map((p) => (
                <tr key={`${p.sectionId}${p.subjectId}`}>
                  <td className="border border-line p-2">{p.className}</td>
                  <td className="border border-line p-2">{p.sectionName}</td>
                  <td className="border border-line p-2">{p.subjectName}</td>
                  <td className="border border-line p-2"><StatusPill status={p.status} /></td>
                  <td className="border border-line p-2"><Meter done={p.entered} total={p.expected} /></td>
                  <td className={`border border-line p-2 ${p.confirmedMissing ? "font-semibold text-danger" : ""}`}>{p.confirmedMissing || "—"}</td>
                  <td className="border border-line p-2">
                    <div className="flex gap-3">
                      <Link href={`/staff/exams/${id}/grid?section=${p.sectionId}&subject=${p.subjectId}`} className="font-bold text-[#6B4E0E] underline">নম্বর</Link>
                      {(p.status === "submitted" || p.status === "approved") && exam.status !== "published" && (
                        <form action={examTransition}>
                          <input type="hidden" name="examId" value={id} />
                          <input type="hidden" name="sectionId" value={p.sectionId} />
                          <input type="hidden" name="subjectId" value={p.subjectId} />
                          <button name="op" value="reopen" className="underline">সম্পাদনার জন্য খুলুন</button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}
