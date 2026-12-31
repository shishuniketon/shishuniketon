export const instant = false;

import Link from "next/link";
import { ActionForm, Field, inputCls } from "@/components/action-form";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole, STAFF_ROLES } from "@/lib/auth/session";
import { absentMessages, existingAttendance, rosterFor, sectionsFor } from "@/lib/services/attendance";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { markMessageSent, saveAttendanceAction } from "../actions";
import { addHolidayAction, deleteHolidayAction, saveStaffAttendanceAction } from "../super-actions";

export const metadata = { title: "দৈনিক উপস্থিতি ও ছুটির তালিকা" };

const bn = (n: number | string) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

export default async function AttendancePage({ searchParams }: PageProps<"/staff/attendance">) {
  const s = await requireRole(STAFF_ROLES);
  const admin = ADMIN_ROLES.includes(s.role);
  const q = await searchParams;
  const tab = typeof q.tab === "string" ? q.tab : "daily";
  const db = supabaseAdmin();
  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);

  const sections = await sectionsFor(db, { userId: s.userId, role: s.role });
  const sectionId = typeof q.section === "string" && sections.some((x) => x.id === q.section) ? q.section : undefined;
  const date = typeof q.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : today;
  const month = typeof q.month === "string" && /^\d{4}-\d{2}$/.test(q.month) ? q.month : currentMonth;

  const roster = sectionId ? await rosterFor(db, sectionId) : [];
  const existing = tab === "daily" && sectionId ? await existingAttendance(db, sectionId, date).catch(() => new Map<string, string>()) : new Map<string, string>();
  const messages = tab === "daily" && sectionId && existing.size ? await absentMessages(db, { sectionId, date }).catch(() => []) : [];

  // Monthly report data
  let reportRows: { roll: number; name: string; present: number; absent: number; late: number; leave: number; total: number }[] = [];
  if (tab === "report" && sectionId && roster.length) {
    try {
      const start = `${month}-01`;
      const end = `${month}-31`;
      const { data: logs } = await db
        .from("attendance")
        .select("enrollment_id, status")
        .in("enrollment_id", roster.map((r) => r.enrollmentId))
        .gte("on_date", start)
        .lte("on_date", end);
      reportRows = roster.map((r) => {
        const mine = (logs ?? []).filter((l) => l.enrollment_id === r.enrollmentId);
        return {
          roll: r.roll,
          name: r.name,
          present: mine.filter((m) => m.status === "present").length,
          absent: mine.filter((m) => m.status === "absent").length,
          late: mine.filter((m) => m.status === "late").length,
          leave: mine.filter((m) => m.status === "leave").length,
          total: mine.length,
        };
      });
    } catch {
      reportRows = [];
    }
  }

  // Staff attendance & holidays for admins
  let staffList: { id: string; name: string; designation: string | null; status?: string }[] = [];
  let holidays: { id: string; on_date: string; title: string }[] = [];
  if (admin && tab === "staff") {
    const [{ data: teachers }, { data: satt }] = await Promise.all([
      db.from("teachers").select("id, designation, profiles ( full_name )").eq("is_active", true),
      db.from("staff_attendance").select("teacher_id, status").eq("on_date", date).then((r) => r, () => ({ data: [] })),
    ]);
    const stMap = new Map(((satt ?? []) as { teacher_id: string; status: string }[]).map((x) => [x.teacher_id, x.status]));
    staffList = (teachers ?? []).map((t) => ({
      id: t.id,
      name: (t.profiles as unknown as { full_name: string })?.full_name ?? "শিক্ষক",
      designation: t.designation,
      status: stMap.get(t.id),
    }));
  }
  if (admin && tab === "holidays") {
    try {
      const { data: h } = await db.from("holidays").select("id, on_date, title").order("on_date");
      holidays = h ?? [];
    } catch {
      holidays = [];
    }
  }

  const tabs = [
    ["daily", "দৈনিক হাজিরা"],
    ["report", "মাসিক রিপোর্ট"],
    ...(admin ? ([["staff", "শিক্ষক উপস্থিতি"], ["holidays", "ছুটির ক্যালেন্ডার"]] as const) : []),
  ] as const;

  return (
    <main className="grid max-w-4xl gap-6">
      <PageHeader
        title="উপস্থিতি ও ছুটির ক্যালেন্ডার"
        subtitle="১ মিনিটে শ্রেণির প্রতিদিনের হাজিরা নিন, অনুপস্থিত শিক্ষার্থীর অভিভাবককে WhatsApp-এ জানান এবং মাসিক রিপোর্ট দেখুন।"
        steps={[
          "শ্রেণি-শাখা এবং তারিখ বেছে ‘দেখুন’ চাপুন।",
          "সবাই আগে থেকেই ‘উপস্থিত’ ধরা আছে—যারা আসেনি শুধু তাদের ঘরে টিক দিয়ে ‘সংরক্ষণ করুন’ চাপুন।",
          "সেভ করার সাথে সাথে নিচে অনুপস্থিতদের অভিভাবকের জন্য তৈরি WhatsApp লিংক চলে আসবে।",
        ]}
        backHref="/staff"
      />

      <nav className="flex flex-wrap gap-2">
        {tabs.map(([k, label]) => (
          <Link
            key={k}
            href={`/staff/attendance?tab=${k}${sectionId ? `&section=${sectionId}` : ""}`}
            className={`rounded-xl px-4 py-2 text-sm font-bold ${tab === k ? "bg-[#111111] text-[#F2C230]" : "border border-[#C8961E] bg-white hover:bg-[#F2DA94]"}`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {typeof q.error === "string" && <p role="alert" className="rounded-xl border border-danger bg-[#FBEDED] p-3 text-sm font-bold text-danger">{q.error}</p>}
      {q.saved && <p role="status" className="rounded-xl border border-[#C8961E] bg-[#FBE9B0] p-3 text-sm font-bold text-[#111111]">উপস্থিতি সংরক্ষিত হয়েছে ✓</p>}

      {tab === "daily" && (
        <>
          <section className={panelCard}>
            <form className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="tab" value="daily" />
              <label className="text-sm font-bold">
                শ্রেণি ও শাখা
                <select name="section" defaultValue={sectionId} className={inputCls}>
                  <option value="">বেছে নিন</option>
                  {sections.map((x) => <option key={x.id} value={x.id}>{x.classes.name_bn || x.classes.name} · {x.name_bn || x.name}</option>)}
                </select>
              </label>
              <label className="text-sm font-bold">
                তারিখ
                <input type="date" name="date" defaultValue={date} max={today} className={inputCls} />
              </label>
              <button className="h-10 rounded-lg bg-[#111111] px-5 text-sm font-bold text-[#F2C230]">দেখুন</button>
            </form>
            {sections.length === 0 && <p className="mt-3 text-sm text-muted">আপনাকে কোনো শ্রেণির দায়িত্ব দেওয়া হয়নি।</p>}
          </section>

          {sectionId && (
            <form action={saveAttendanceAction} className={`${panelCard} grid gap-3`}>
              <input type="hidden" name="sectionId" value={sectionId} />
              <input type="hidden" name="date" value={date} />
              <p className="text-sm font-semibold text-[#6B4E0E]">সবাই ডিফল্টভাবে উপস্থিত। শুধু অনুপস্থিত, দেরি বা ছুটিতে থাকা শিক্ষার্থীদের ঘরে টিক দিন।</p>
              <table className="w-full border-collapse bg-white text-sm">
                <thead>
                  <tr>{["রোল", "নাম", "অনুপস্থিত", "দেরি", "ছুটি"].map((h) => <th key={h} className="border border-line p-2.5 text-left">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {roster.map((r) => {
                    const st = existing.get(r.enrollmentId);
                    return (
                      <tr key={r.enrollmentId}>
                        <td className="border border-line p-2.5 font-bold">{bn(r.roll)}</td>
                        <td className="border border-line p-2.5 font-semibold">{r.name}</td>
                        {(["absent", "late", "leave"] as const).map((k) => (
                          <td key={k} className="border border-line p-2.5">
                            <input type="checkbox" name={k} value={r.enrollmentId} defaultChecked={st === k} className="h-5 w-5" aria-label={`${r.name} ${k}`} />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {roster.length === 0 ? (
                <p className="text-sm text-muted">এই শাখায় কোনো শিক্ষার্থী নেই।</p>
              ) : (
                <button className="h-11 justify-self-start rounded-lg bg-[#C8961E] px-6 font-bold text-[#111111] hover:bg-[#A97A12]">সংরক্ষণ করুন</button>
              )}
            </form>
          )}

          {messages.length > 0 && (
            <section className={panelCard}>
              <h2 className="text-base font-extrabold">অনুপস্থিতদের অভিভাবককে জানান (WhatsApp)</h2>
              <ul className="mt-3 grid gap-3 text-sm">
                {messages.map((m) => (
                  <li key={m.enrollmentId} className="grid gap-1 rounded-xl border border-[#E8D49A] bg-white p-3">
                    <span className="font-bold">রোল {bn(m.roll)} · {m.name}</span>
                    {m.link ? (
                      <span className="flex flex-wrap items-center gap-3">
                        <a href={m.link} target="_blank" rel="noopener noreferrer" className="rounded bg-[#111111] px-3 py-1 text-xs font-bold text-[#F2C230]">WhatsApp এ খুলুন</a>
                        <form action={markMessageSent}>
                          <input type="hidden" name="studentId" value={m.studentId ?? ""} />
                          <input type="hidden" name="guardianId" value={m.guardianId ?? ""} />
                          <input type="hidden" name="body" value={m.text} />
                          <button className="text-xs font-bold underline">পাঠানো হয়েছে চিহ্নিত করুন</button>
                        </form>
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-danger">অভিভাবকের বৈধ মোবাইল নম্বর নেই।</span>
                    )}
                    <span className="text-xs text-muted">{m.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {tab === "report" && (
        <section className={panelCard}>
          <h2 className="text-lg font-extrabold">মাসিক উপস্থিতি রিপোর্ট</h2>
          <form className="mt-3 flex flex-wrap items-end gap-3">
            <input type="hidden" name="tab" value="report" />
            <Field label="শ্রেণি ও শাখা">
              <select name="section" defaultValue={sectionId} required className={inputCls}>
                <option value="">বেছে নিন</option>
                {sections.map((x) => <option key={x.id} value={x.id}>{x.classes.name_bn || x.classes.name} · {x.name_bn || x.name}</option>)}
              </select>
            </Field>
            <Field label="মাস"><input type="month" name="month" defaultValue={month} className={inputCls} /></Field>
            <button className="h-10 rounded-lg bg-[#111111] px-5 text-sm font-bold text-[#F2C230]">রিপোর্ট দেখুন</button>
          </form>
          {sectionId && reportRows.length > 0 && (
            <table className="mt-4 w-full bg-white text-sm">
              <thead>
                <tr>
                  <th className="border p-2 text-left">রোল</th>
                  <th className="border p-2 text-left">নাম</th>
                  <th className="border p-2 text-center">মোট দিন</th>
                  <th className="border p-2 text-center">উপস্থিত</th>
                  <th className="border p-2 text-center">অনুপস্থিত</th>
                  <th className="border p-2 text-center">দেরি</th>
                  <th className="border p-2 text-center">উপস্থিতির হার</th>
                </tr>
              </thead>
              <tbody>
                {reportRows.map((r) => {
                  const pct = r.total > 0 ? Math.round(((r.present + r.late) / r.total) * 100) : 0;
                  return (
                    <tr key={r.roll}>
                      <td className="border p-2 font-bold">{bn(r.roll)}</td>
                      <td className="border p-2 font-semibold">{r.name}</td>
                      <td className="border p-2 text-center">{bn(r.total)}</td>
                      <td className="border p-2 text-center font-bold text-[#8A6410]">{bn(r.present)}</td>
                      <td className="border p-2 text-center font-bold text-danger">{bn(r.absent)}</td>
                      <td className="border p-2 text-center">{bn(r.late)}</td>
                      <td className="border p-2 text-center font-bold">{r.total > 0 ? `${bn(pct)}%` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      )}

      {admin && tab === "staff" && (
        <section className={panelCard}>
          <h2 className="text-lg font-extrabold">শিক্ষক ও কর্মচারীদের উপস্থিতি</h2>
          <form className="mt-3 flex items-end gap-3">
            <input type="hidden" name="tab" value="staff" />
            <Field label="তারিখ"><input type="date" name="date" defaultValue={date} max={today} className={inputCls} /></Field>
            <button className="h-10 rounded-lg bg-[#111111] px-4 text-sm font-bold text-[#F2C230]">দেখুন</button>
          </form>
          <ActionForm action={saveStaffAttendanceAction} submit="শিক্ষক উপস্থিতি সংরক্ষণ" className="mt-4 grid gap-3">
            <input type="hidden" name="date" value={date} />
            <table className="w-full bg-white text-sm">
              <thead>
                <tr>
                  <th className="border p-2 text-left">নাম</th>
                  <th className="border p-2 text-left">অনুপস্থিত</th>
                  <th className="border p-2 text-left">দেরি</th>
                  <th className="border p-2 text-left">ছুটি</th>
                </tr>
              </thead>
              <tbody>
                {staffList.map((t) => (
                  <tr key={t.id}>
                    <td className="border p-2 font-bold">{t.name} {t.designation ? <span className="text-xs font-normal text-muted">({t.designation})</span> : ""}</td>
                    {(["absent", "late", "leave"] as const).map((k) => (
                      <td key={k} className="border p-2"><input type="checkbox" name={k} value={t.id} defaultChecked={t.status === k} className="h-5 w-5" /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </ActionForm>
        </section>
      )}

      {admin && tab === "holidays" && (
        <div className="grid gap-6 md:grid-cols-2">
          <section className={panelCard}>
            <h2 className="text-lg font-extrabold">সরকারি ও বিদ্যালয় ছুটি যোগ করুন</h2>
            <p className="mt-1 text-xs text-muted">এখানে ছুটি যোগ করলে ওয়েবসাইটের ‘একাডেমিক’ পাতায় শিক্ষাপঞ্জি হিসেবে দেখা যাবে।</p>
            <ActionForm action={addHolidayAction} submit="ছুটি যোগ করুন" className="mt-3 grid gap-3">
              <Field label="তারিখ *"><input name="onDate" type="date" required className={inputCls} /></Field>
              <Field label="ছুটির কারণ / শিরোনাম *"><input name="title" required placeholder="যেমন: বিজয় দিবস / গ্রীষ্মকালীন ছুটি" className={inputCls} /></Field>
            </ActionForm>
          </section>
          <section className={panelCard}>
            <h2 className="mb-3 text-lg font-extrabold">ঘোষিত ছুটির তালিকা ({holidays.length})</h2>
            <ul className="grid gap-2 text-sm">
              {holidays.map((h) => (
                <li key={h.id} className="flex items-center justify-between rounded-lg border border-[#E8D49A] bg-white p-2.5">
                  <span><b>{bn(h.on_date)}</b> — {h.title}</span>
                  <form action={deleteHolidayAction}>
                    <input type="hidden" name="id" value={h.id} />
                    <button className="text-xs font-bold text-danger underline">মুছুন</button>
                  </form>
                </li>
              ))}
              {holidays.length === 0 && <li className="text-muted">কোনো ছুটি যোগ করা হয়নি।</li>}
            </ul>
          </section>
        </div>
      )}
    </main>
  );
}
