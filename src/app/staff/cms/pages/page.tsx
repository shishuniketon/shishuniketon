export const instant = false;

import Link from "next/link";
import { ActionForm, Field, inputCls } from "@/components/action-form";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { savePageAction } from "../../actions";
import { saveCommitteeAction } from "../../super-actions";

export const metadata = { title: "তথ্য পাতা ও পরিচালনা কমিটি" };

const SLUGS = [
  ["about", "আমাদের সম্পর্কে (ইতিহাস --- লক্ষ্য --- উদ্দেশ্য লিখতে তিনটি --- ব্যবহার করুন)"],
  ["academics", "একাডেমিক"],
  ["admissions", "ভর্তি"],
] as const;

export default async function PagesEditor() {
  await requireRole(ADMIN_ROLES);
  const db = supabaseAdmin();
  let missingTable = false;
  let pages: { slug: string; title: string; body_html: string }[] = [];
  let committeeText = "";

  try {
    const [pRes, cRes] = await Promise.all([
      db.from("pages").select("slug, title, body_html").order("slug"),
      db.from("site_settings").select("value").eq("key", "committee").maybeSingle(),
    ]);
    if (pRes.error) missingTable = true;
    else {
      pages = pRes.data ?? [];
      const members = ((cRes.data?.value as { members?: { name: string; role: string }[] } | undefined)?.members ?? []);
      committeeText = members.map((m) => `${m.name} | ${m.role}`).join("\n");
    }
  } catch {
    missingTable = true;
  }

  const customPages = pages.filter((p) => !["about", "academics", "admissions"].includes(p.slug));

  return (
    <main className="grid max-w-4xl gap-8">
      <PageHeader
        title="তথ্য পাতা ও পরিচালনা কমিটি"
        subtitle="ওয়েবসাইটের পাতাগুলোর লেখা বদলান, নতুন পাতা (যেমন ‘বিদ্যালয়ের নিয়মাবলী’) বানান এবং পরিচালনা কমিটির তালিকা আপডেট করুন।"
        backHref="/staff"
      />

      {missingTable ? (
        <p className={panelCard}>তথ্য পাতার টেবিল (<code>0003_operations.sql</code>) এখনো ডাটাবেসে তৈরি হয়নি।</p>
      ) : (
        <>
          <section className={panelCard}>
            <h2 className="text-lg font-extrabold">১. পরিচালনা কমিটি (Managing Committee)</h2>
            <p className="mt-1 text-xs text-muted">প্রতি লাইনে একজনের নাম ও পদবি মাঝখানে <code>|</code> দিয়ে লিখুন। যেমন: <code>জনাব আবুল কালাম | সভাপতি, গভর্নিং বডি</code></p>
            <ActionForm action={saveCommitteeAction} submit="কমিটি সংরক্ষণ করুন" className="mt-3 grid gap-3">
              <textarea name="members" rows={4} defaultValue={committeeText} placeholder="জনাব আবুল কালাম | সভাপতি" className="block w-full border border-[#D9C58F] bg-white p-2 text-sm" />
            </ActionForm>
          </section>

          {SLUGS.map(([slug, label]) => {
            const p = pages.find((x) => x.slug === slug);
            return (
              <ActionForm key={slug} action={savePageAction} submit={`সংরক্ষণ ও প্রকাশ`} className={`${panelCard} grid gap-3`}>
                <input type="hidden" name="slug" value={slug} />
                <Field label={`${label}: শিরোনাম`}><input name="title" required defaultValue={p?.title ?? label.split(" ")[0]} className={inputCls} /></Field>
                <Field label="লেখা"><textarea name="body" rows={7} defaultValue={p?.body_html ?? ""} className="mt-1 block w-full border border-[#D9C58F] bg-white p-2" /></Field>
              </ActionForm>
            );
          })}

          <section className={panelCard}>
            <h2 className="text-lg font-extrabold">২. নতুন কাস্টম পাতা তৈরি করুন (যেমন: বিদ্যালয়ের নিয়মাবলী)</h2>
            <ActionForm action={savePageAction} submit="নতুন পাতা প্রকাশ করুন" className="mt-3 grid gap-3">
              <Field label="পাতার ইংরেজি ঠিকানা / Slug (ছোট হাতের অক্ষর ও ড্যাশ, যেমন school-rules)">
                <input name="slug" required pattern="[a-z0-9-]+" placeholder="school-rules" className={inputCls} />
              </Field>
              <Field label="পাতার শিরোনাম *"><input name="title" required placeholder="বিদ্যালয়ের নিয়মাবলী" className={inputCls} /></Field>
              <Field label="বিস্তারিত লেখা"><textarea name="body" rows={6} className="mt-1 block w-full border border-[#D9C58F] bg-white p-2" /></Field>
            </ActionForm>
            {customPages.length > 0 && (
              <ul className="mt-4 grid gap-2 text-sm">
                {customPages.map((cp) => (
                  <li key={cp.slug} className="flex items-center justify-between rounded-lg border border-[#E8D49A] bg-white p-2.5">
                    <span><b>{cp.title}</b> (<code>/p/{cp.slug}</code>)</span>
                    <Link href={`/p/${cp.slug}`} className="font-bold text-[#6B4E0E] underline">পাতা দেখুন →</Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
