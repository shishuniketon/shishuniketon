export const instant = false;

import { ActionForm, Field } from "@/components/action-form";
import { PageHeader, panelCard, QuickTip } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { retryEmailAction, saveTemplateAction } from "../super-actions";

export const metadata = { title: "WhatsApp ও ইমেইল" };

export default async function CommunicationPage() {
  await requireRole(ADMIN_ROLES);
  const db = supabaseAdmin();

  let missingTable = false;
  let templates: { id: string; key: string; name: string; body: string }[] = [];
  let logs: { id: string; channel: string; body: string; status: string; created_at: string }[] = [];
  let emails: { id: string; to_email: string; subject: string; status: string; attempts: number; last_error: string | null; created_at: string }[] = [];

  try {
    const [tRes, lRes, eRes] = await Promise.all([
      db.from("message_templates").select("id, key, name, body").order("key"),
      db.from("message_log").select("id, channel, body, status, created_at").order("created_at", { ascending: false }).limit(30),
      db.from("email_queue").select("id, to_email, subject, status, attempts, last_error, created_at").order("created_at", { ascending: false }).limit(30),
    ]);
    if (tRes.error) missingTable = true;
    else {
      templates = tRes.data ?? [];
      logs = lRes.data ?? [];
      emails = eRes.data ?? [];
    }
  } catch {
    missingTable = true;
  }

  return (
    <main className="grid max-w-5xl gap-8">
      <PageHeader
        title="WhatsApp টেমপ্লেট ও ইমেইল কিউ"
        subtitle="ফলাফল, অনুপস্থিতি ও বকেয়া ফি-র জন্য WhatsApp বার্তার ভাষা নিজের মতো ঠিক করুন এবং ইমেইল পাঠানোর অবস্থা দেখুন।"
        backHref="/staff"
      />

      <QuickTip title="বার্তায় স্বয়ংক্রিয় নাম/রোল বসানোর নিয়ম">
        নিচের শব্দগুলো দ্বিতীয় বন্ধনীসহ লিখলে সিস্টেম নিজে থেকেই শিক্ষার্থী বা পরীক্ষার তথ্য বসিয়ে দেবে:
        {" "}<code>{"{student_name}"}</code>, <code>{"{class}"}</code>, <code>{"{roll}"}</code>, <code>{"{exam}"}</code>, <code>{"{gpa}"}</code>, <code>{"{amount}"}</code>, <code>{"{link}"}</code>
      </QuickTip>

      {missingTable ? (
        <p className={panelCard}>যোগাযোগের টেবিলগুলো (<code>0003_operations.sql</code>) এখনো ডাটাবেসে তৈরি হয়নি।</p>
      ) : (
        <>
          <section className={panelCard}>
            <h2 className="mb-3 text-lg font-extrabold">১. WhatsApp বার্তার টেমপ্লেট</h2>
            <div className="grid gap-4">
              {templates.map((t) => (
                <ActionForm key={t.id} action={saveTemplateAction} submit={`${t.name} সেভ করুন`} className="grid gap-2 rounded-xl border border-[#E8D49A] bg-white p-4">
                  <input type="hidden" name="id" value={t.id} />
                  <Field label={`${t.name} (${t.key})`}>
                    <textarea name="body" rows={2} defaultValue={t.body} required className="mt-1 block w-full border border-[#D9C58F] p-2 text-sm" />
                  </Field>
                </ActionForm>
              ))}
            </div>
          </section>

          <div className="grid gap-6 md:grid-cols-2">
            <section className={panelCard}>
              <h2 className="mb-3 text-lg font-extrabold">২. ইমেইল কিউ (Email Queue)</h2>
              <ul className="grid gap-2 text-sm">
                {emails.map((e) => (
                  <li key={e.id} className="rounded-xl border border-[#E8D49A] bg-white p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{e.to_email}</span>
                      <span className="rounded bg-[#FBE9B0] px-2 py-0.5 text-xs font-bold">{e.status}</span>
                    </div>
                    <p className="text-xs text-[#4A4535]">{e.subject}</p>
                    {e.last_error && <p className="mt-1 text-xs text-danger">{e.last_error}</p>}
                    {e.status === "failed" && (
                      <form action={retryEmailAction} className="mt-2">
                        <input type="hidden" name="id" value={e.id} />
                        <button className="text-xs font-bold underline">আবার চেষ্টা করুন</button>
                      </form>
                    )}
                  </li>
                ))}
                {emails.length === 0 && <li className="text-sm text-muted">কোনো ইমেইল সারিতে নেই।</li>}
              </ul>
            </section>

            <section className={panelCard}>
              <h2 className="mb-3 text-lg font-extrabold">৩. WhatsApp বার্তার লগ</h2>
              <ul className="grid gap-2 text-sm">
                {logs.map((l) => (
                  <li key={l.id} className="rounded-xl border border-[#E8D49A] bg-white p-3">
                    <p className="text-xs font-bold text-[#6B4E0E]">{l.channel.toUpperCase()} · {l.status === "sent" ? "পাঠানো হয়েছে" : l.status}</p>
                    <p className="mt-1 text-xs">{l.body}</p>
                  </li>
                ))}
                {logs.length === 0 && <li className="text-sm text-muted">এখনো কোনো বার্তা লগ নেই।</li>}
              </ul>
            </section>
          </div>
        </>
      )}
    </main>
  );
}
