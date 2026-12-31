export const instant = false;

import { ActionForm, Field, inputCls } from "@/components/action-form";
import { PageHeader, panelCard, QuickTip } from "@/components/staff/ui";
import { requireRole, STAFF_ROLES, SUPER_ADMIN_ROLES } from "@/lib/auth/session";
import { DAYS_BN, listRoutines } from "@/lib/services/routines";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { addRoutineSlotAction, deleteRoutineSlotAction, toggleRoutinePublishAction } from "../super-actions";

export const metadata = { title: "ক্লাস ও পরীক্ষার রুটিন" };

export default async function RoutinesPage({ searchParams }: PageProps<"/staff/routines">) {
  const s = await requireRole(STAFF_ROLES);
  const superAdmin = SUPER_ADMIN_ROLES.includes(s.role);
  const q = await searchParams;
  const db = supabaseAdmin();

  const [{ data: sessions }, { data: classes }, { data: sections }, { data: subjects }, { data: teachers }, { data: exams }] = await Promise.all([
    db.from("academic_sessions").select("id, name, is_current").eq("is_active", true).order("name", { ascending: false }),
    db.from("classes").select("id, name, name_bn").eq("is_active", true).order("display_order"),
    db.from("sections").select("id, name, name_bn, class_id").eq("is_active", true).order("name"),
    db.from("subjects").select("id, name, name_bn, class_id").eq("is_active", true).order("display_order"),
    db.from("teachers").select("id, profiles ( full_name )").eq("is_active", true),
    db.from("exams").select("id, name, name_bn").order("created_at", { ascending: false }),
  ]);

  const kind = q.kind === "exam" ? "exam" : "class";
  const pickedClass = typeof q.class === "string" && q.class ? q.class : undefined;
  const currentSession = sessions?.find((x) => x.is_current)?.id ?? sessions?.[0]?.id;

  const rows = await listRoutines(db, { sessionId: currentSession, kind, classId: pickedClass, publishedOnly: !superAdmin });
  const nm = (x?: { name: string; name_bn: string | null } | null) => x?.name_bn || x?.name || "";
  const dayLabel = (k: string | null) => DAYS_BN.find((d) => d.key === k)?.label ?? k ?? "—";

  return (
    <main className="grid max-w-6xl gap-8">
      <PageHeader
        title="ক্লাস ও পরীক্ষার রুটিন"
        subtitle={
          superAdmin
            ? "ক্লাস রুটিন ও পরীক্ষার সময়সূচি তৈরি ও প্রকাশ করুন। প্রকাশ করলে শিক্ষক, শিক্ষার্থী ও অভিভাবকরা নিজ নিজ পোর্টালে দেখতে পাবেন।"
            : "বিদ্যালয়ের প্রকাশিত ক্লাস ও পরীক্ষার রুটিন দেখুন (রুটিন তৈরি ও পরিবর্তনের ক্ষমতা শুধু সুপার অ্যাডমিনের)।"
        }
        steps={
          superAdmin
            ? [
                "১. ‘ক্লাস রুটিন’ বা ‘পরীক্ষার রুটিন’ বেছে শ্রেণি, দিন/তারিখ, সময়, বিষয় ও শিক্ষক দিন।",
                "২. একই শিক্ষক একই সময়ে অন্য ক্লাসে থাকলে সিস্টেম নিজেই সতর্ক করবে।",
                "৩. ‘প্রকাশ করুন’ টিক থাকলে ওয়েবসাইটের একাডেমিক পাতা ও শিক্ষার্থী-অভিভাবক পোর্টালে দেখা যাবে।",
              ]
            : undefined
        }
        backHref="/staff"
      />

      {!superAdmin && (
        <QuickTip title="শুধুমাত্র দেখার জন্য">
          নিয়ম অনুযায়ী রুটিন তৈরি ও পরিবর্তনের দায়িত্ব শুধুমাত্র সুপার অ্যাডমিনের। আপনি এখান থেকে রুটিন দেখতে পারবেন।
        </QuickTip>
      )}

      {/* Kind switcher & Class filter */}
      <section className={panelCard}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <a href="/staff/routines?kind=class" className={`rounded-lg px-4 py-2 text-sm font-bold ${kind === "class" ? "bg-[#111111] text-[#F2C230]" : "border border-[#C8961E] bg-white"}`}>
              ক্লাস রুটিন
            </a>
            <a href="/staff/routines?kind=exam" className={`rounded-lg px-4 py-2 text-sm font-bold ${kind === "exam" ? "bg-[#111111] text-[#F2C230]" : "border border-[#C8961E] bg-white"}`}>
              পরীক্ষার রুটিন
            </a>
          </div>
          <form className="flex items-center gap-2">
            <input type="hidden" name="kind" value={kind} />
            <select name="class" defaultValue={pickedClass ?? ""} className="h-10 border border-[#D9C58F] bg-white px-3 text-sm">
              <option value="">সব শ্রেণি</option>
              {classes?.map((c) => <option key={c.id} value={c.id}>{nm(c)}</option>)}
            </select>
            <button className="h-10 rounded-lg bg-[#111111] px-4 text-sm font-bold text-[#F2C230]">দেখুন</button>
          </form>
        </div>
      </section>

      {/* Super Admin creation form */}
      {superAdmin && (
        <section className={panelCard}>
          <h2 className="text-lg font-extrabold">{kind === "class" ? "নতুন ক্লাস পিরিয়ড যোগ করুন" : "পরীক্ষার সময়সূচি যোগ করুন"}</h2>
          <ActionForm action={addRoutineSlotAction} submit="রুটিনে যোগ করুন" className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="hidden" name="kind" value={kind} />
            <Field label="শিক্ষাবর্ষ">
              <select name="sessionId" defaultValue={currentSession} required className={inputCls}>
                {sessions?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </Field>
            <Field label="শ্রেণি *">
              <select name="classId" required className={inputCls}>
                {classes?.map((c) => <option key={c.id} value={c.id}>{nm(c)}</option>)}
              </select>
            </Field>
            <Field label="শাখা (ঐচ্ছিক)">
              <select name="sectionId" className={inputCls}>
                <option value="">সব শাখা</option>
                {sections?.map((sec) => <option key={sec.id} value={sec.id}>{nm(classes?.find((c) => c.id === sec.class_id))} · {nm(sec)}</option>)}
              </select>
            </Field>
            {kind === "class" ? (
              <Field label="বার *">
                <select name="dayOfWeek" required className={inputCls}>
                  {DAYS_BN.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
                </select>
              </Field>
            ) : (
              <>
                <Field label="পরীক্ষা">
                  <select name="examId" className={inputCls}>
                    <option value="">বেছে নিন (ঐচ্ছিক)</option>
                    {exams?.map((e) => <option key={e.id} value={e.id}>{nm(e)}</option>)}
                  </select>
                </Field>
                <Field label="পরীক্ষার তারিখ *"><input name="examDate" type="date" required className={inputCls} /></Field>
              </>
            )}
            <Field label="পিরিয়ড নম্বর"><input name="periodNo" type="number" min="1" max="15" defaultValue={1} className={inputCls} /></Field>
            <Field label="শুরুর সময় *"><input name="startTime" required placeholder="09:30" className={inputCls} /></Field>
            <Field label="শেষের সময় *"><input name="endTime" required placeholder="10:15" className={inputCls} /></Field>
            <Field label="বিষয়">
              <select name="subjectId" className={inputCls}>
                <option value="">অথবা নিচে নাম লিখুন (যেমন টিফিন)</option>
                {subjects?.map((sub) => <option key={sub.id} value={sub.id}>{nm(classes?.find((c) => c.id === sub.class_id))} · {nm(sub)}</option>)}
              </select>
            </Field>
            <Field label="বিশেষ নাম (টিফিন/বিরতি হলে)"><input name="subjectName" placeholder="টিফিন / অ্যাসেম্বলি" className={inputCls} /></Field>
            <Field label="শিক্ষক">
              <select name="teacherId" className={inputCls}>
                <option value="">নির্ধারিত নয়</option>
                {teachers?.map((t) => <option key={t.id} value={t.id}>{(t.profiles as unknown as { full_name: string })?.full_name}</option>)}
              </select>
            </Field>
            <Field label="কক্ষ নং (Room)"><input name="room" placeholder="রুম ১০১" className={inputCls} /></Field>
            <label className="self-end pb-2 text-sm font-bold"><input type="checkbox" name="isPublished" defaultChecked /> এখনই প্রকাশ করুন</label>
          </ActionForm>
        </section>
      )}

      {/* Schedule Table */}
      <section className={panelCard}>
        <h2 className="mb-3 text-lg font-extrabold">{kind === "class" ? "ক্লাস রুটিন তালিকা" : "পরীক্ষার রুটিন তালিকা"} ({rows.length})</h2>
        {rows.length === 0 ? (
          <p className="py-4 text-sm text-muted">এখনো কোনো রুটিন যোগ করা হয়নি।</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full bg-white text-sm">
              <thead>
                <tr>
                  <th className="border p-2.5 text-left">শ্রেণি ও শাখা</th>
                  <th className="border p-2.5 text-left">{kind === "class" ? "বার" : "তারিখ"}</th>
                  <th className="border p-2.5 text-left">পিরিয়ড ও সময়</th>
                  <th className="border p-2.5 text-left">বিষয়</th>
                  <th className="border p-2.5 text-left">শিক্ষক / কক্ষ</th>
                  {superAdmin && <th className="border p-2.5 text-left">কাজ</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="border p-2.5 font-bold">{nm(r.classes)}{r.sections ? ` (${nm(r.sections)})` : ""}</td>
                    <td className="border p-2.5">{kind === "class" ? dayLabel(r.day_of_week) : r.exam_date}</td>
                    <td className="border p-2.5">{r.period_no}ম · {r.start_time} – {r.end_time}</td>
                    <td className="border p-2.5 font-semibold">{r.subjects ? nm(r.subjects) : r.subject_name}</td>
                    <td className="border p-2.5 text-xs">
                      {r.teachers?.profiles?.full_name ?? "—"}
                      {r.room ? ` · কক্ষ ${r.room}` : ""}
                    </td>
                    {superAdmin && (
                      <td className="border p-2.5">
                        <div className="flex gap-3">
                          <form action={toggleRoutinePublishAction}>
                            <input type="hidden" name="id" value={r.id} />
                            <input type="hidden" name="publish" value={r.is_published ? "false" : "true"} />
                            <button className="text-xs font-bold underline">{r.is_published ? "প্রকাশিত" : "খসড়া"}</button>
                          </form>
                          <form action={deleteRoutineSlotAction}>
                            <input type="hidden" name="id" value={r.id} />
                            <button className="text-xs font-bold text-danger underline">মুছুন</button>
                          </form>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
