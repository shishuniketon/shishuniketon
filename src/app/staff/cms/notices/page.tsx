export const instant = false;

import { ActionForm, Field, inputCls } from "@/components/action-form";
import { MediaUploadField } from "@/components/staff/image-upload";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { noticeOp, saveNotice } from "../../actions";
import { eventOpAction, saveEventAction } from "../../super-actions";

export const metadata = { title: "নোটিশ ও অনুষ্ঠান" };

export default async function NoticesAdmin() {
  await requireRole(ADMIN_ROLES);
  const db = supabaseAdmin();
  let missingTable = false;
  let notices: { id: string; title: string; category: string; status: string; is_ticker: boolean; file_path: string | null }[] = [];
  let events: { id: string; title: string; starts_on: string; status: string }[] = [];

  try {
    const [nRes, eRes] = await Promise.all([
      db.from("notices").select("id, title, category, status, is_ticker, file_path").order("created_at", { ascending: false }).limit(100),
      db.from("events").select("id, title, starts_on, status").order("starts_on", { ascending: false }).limit(50),
    ]);
    if (nRes.error) missingTable = true;
    else {
      notices = nRes.data ?? [];
      events = eRes.data ?? [];
    }
  } catch {
    missingTable = true;
  }

  return (
    <main className="grid max-w-5xl gap-8">
      <PageHeader
        title="নোটিশ, বিজ্ঞপ্তি ও আসন্ন অনুষ্ঠান"
        subtitle="বিদ্যালয়ের যেকোনো জরুরি নোটিশ বা আসন্ন অনুষ্ঠান এখানে লিখলেই ওয়েবসাইটের হোমপেজ ও নোটিশ বোর্ডে দেখা যাবে।"
        backHref="/staff"
      />

      {missingTable ? (
        <p className={panelCard}>নোটিশ টেবিল (<code>0003_operations.sql</code>) এখনো ডাটাবেসে তৈরি হয়নি।</p>
      ) : (
        <div className="grid gap-8 lg:grid-cols-2">
          <section className={panelCard}>
            <h2 className="text-lg font-extrabold">১. নতুন নোটিশ প্রকাশ</h2>
            <ActionForm action={saveNotice} submit="নোটিশ সংরক্ষণ করুন" className="mt-3 grid gap-3">
              <Field label="শিরোনাম *"><input name="title" required className={inputCls} /></Field>
              <Field label="বিস্তারিত"><textarea name="body" rows={4} className="mt-1 block w-full border border-[#D9C58F] bg-white p-2" /></Field>
              <Field label="ধরন">
                <select name="category" className={inputCls}>
                  <option value="general">সাধারণ</option>
                  <option value="exam">পরীক্ষা</option>
                  <option value="admission">ভর্তি</option>
                  <option value="holiday">ছুটি</option>
                </select>
              </Field>
              <MediaUploadField name="filePath" label="সংযুক্ত ফাইল (PDF বা ছবি, ঐচ্ছিক)" folder="notices" allowPdf />
              <label className="text-sm font-semibold"><input type="checkbox" name="ticker" /> হোমপেজের উপরের চলমান বিজ্ঞপ্তিতে (Ticker) দেখান</label>
              <label className="text-sm font-semibold"><input type="checkbox" name="publish" defaultChecked /> এখনই প্রকাশ করুন</label>
            </ActionForm>

            <ul className="mt-5 grid gap-2">
              {notices.map((n) => (
                <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8D49A] bg-white p-3 text-sm">
                  <span>
                    <strong>{n.title}</strong> · {n.status === "published" ? "প্রকাশিত" : "খসড়া"}
                    {n.is_ticker ? " · চলমান" : ""}
                  </span>
                  <form action={noticeOp} className="flex gap-3 text-xs font-bold">
                    <input type="hidden" name="id" value={n.id} />
                    {n.status === "draft" ? (
                      <>
                        <button name="op" value="publish" className="underline">প্রকাশ</button>
                        <button name="op" value="delete" className="text-danger underline">মুছুন</button>
                      </>
                    ) : (
                      <button name="op" value="unpublish" className="underline">প্রকাশ বন্ধ</button>
                    )}
                  </form>
                </li>
              ))}
              {notices.length === 0 && <li className="text-sm text-muted">কোনো নোটিশ নেই।</li>}
            </ul>
          </section>

          <section className={panelCard}>
            <h2 className="text-lg font-extrabold">২. আসন্ন অনুষ্ঠান (Events)</h2>
            <ActionForm action={saveEventAction} submit="অনুষ্ঠান যোগ করুন" className="mt-3 grid gap-3">
              <Field label="অনুষ্ঠানের নাম *"><input name="title" required placeholder="বার্ষিক ক্রীড়া প্রতিযোগিতা" className={inputCls} /></Field>
              <Field label="তারিখ *"><input name="startsOn" type="date" required className={inputCls} /></Field>
              <Field label="শেষ তারিখ (ঐচ্ছিক)"><input name="endsOn" type="date" className={inputCls} /></Field>
              <Field label="সংক্ষিপ্ত বিবরণ"><textarea name="description" rows={3} className="mt-1 block w-full border border-[#D9C58F] bg-white p-2" /></Field>
              <label className="text-sm font-semibold"><input type="checkbox" name="publish" defaultChecked /> এখনই প্রকাশ করুন</label>
            </ActionForm>

            <ul className="mt-5 grid gap-2">
              {events.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8D49A] bg-white p-3 text-sm">
                  <span><b>{e.title}</b> ({e.starts_on}) · {e.status === "published" ? "প্রকাশিত" : "খসড়া"}</span>
                  <form action={eventOpAction} className="flex gap-3 text-xs font-bold">
                    <input type="hidden" name="id" value={e.id} />
                    <button name="op" value={e.status === "published" ? "unpublish" : "publish"} className="underline">
                      {e.status === "published" ? "খসড়া করুন" : "প্রকাশ করুন"}
                    </button>
                    <button name="op" value="delete" className="text-danger underline">মুছুন</button>
                  </form>
                </li>
              ))}
              {events.length === 0 && <li className="text-sm text-muted">কোনো অনুষ্ঠান নেই।</li>}
            </ul>
          </section>
        </div>
      )}
    </main>
  );
}
