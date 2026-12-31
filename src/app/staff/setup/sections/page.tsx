export const instant = false;

import Link from "next/link";
import { ActionForm, Field, inputCls } from "@/components/action-form";
import { PageHeader, panelCard, QuickTip } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { addSection } from "../../actions";
import { ensureSectionsAction, updateSectionAction } from "../../super-actions";

export const metadata = { title: "শাখা সেটআপ" };

export default async function SectionsPage() {
  await requireRole(ADMIN_ROLES);
  const db = supabaseAdmin();
  const [{ data: classes }, { data: sections }] = await Promise.all([
    db.from("classes").select("id, name, name_bn").eq("is_active", true).order("display_order"),
    db.from("sections").select("id, name, name_bn, class_id, is_active").order("name"),
  ]);

  return (
    <main className="grid max-w-4xl gap-8">
      <PageHeader
        title="শাখা (Section) সেটআপ"
        subtitle="প্রতিটি শ্রেণিতে কমপক্ষে একটি শাখা (যেমন ‘ক’ বা ‘A’) থাকতে হবে, তবেই শিক্ষার্থী ভর্তি ও নম্বর এন্ট্রি করা যাবে।"
        steps={[
          "আপনার স্কুলে প্রতিটি শ্রেণিতে একটিই শাখা থাকলে নিচের ‘১ ক্লিকে সব শ্রেণিতে ক শাখা তৈরি করুন’ বোতামে চাপ দিন।",
          "কোনো শ্রেণিতে একাধিক শাখা (যেমন A ও B বা ক ও খ) থাকলে আলাদা করে ফর্ম থেকে যোগ করুন।",
        ]}
        backHref="/staff"
        actions={<Link href="/staff/setup/subjects" className="rounded-lg border border-[#C8961E] bg-white px-4 py-2 text-sm font-bold hover:bg-[#F2DA94]">পরবর্তী: বিষয় যোগ →</Link>}
      />

      <QuickTip title="সবচেয়ে সহজ উপায় (নতুনদের জন্য)">
        একটি একটি করে শাখা না বানিয়ে নিচের বোতামে চাপ দিলে যেসব শ্রেণিতে এখনো শাখা নেই, সবগুলোতে স্বয়ংক্রিয়ভাবে ‘ক (A)’ শাখা তৈরি হয়ে যাবে।
        <div className="mt-3">
          <ActionForm action={ensureSectionsAction} submit="১ ক্লিকে সব শ্রেণিতে ‘ক (A)’ শাখা তৈরি করুন" className="grid gap-2" />
        </div>
      </QuickTip>

      <section className={panelCard}>
        <h2 className="text-lg font-extrabold">নতুন শাখা যোগ করুন</h2>
        <ActionForm action={addSection} submit="শাখা যোগ করুন" className="mt-3 grid gap-3 sm:grid-cols-3">
          <Field label="শ্রেণি বেছে নিন">
            <select name="classId" required className={inputCls}>
              {classes?.map((c) => <option key={c.id} value={c.id}>{c.name_bn || c.name}</option>)}
            </select>
          </Field>
          <Field label="শাখার নাম (যেমন A বা B)"><input name="name" required placeholder="A" className={inputCls} /></Field>
          <Field label="বাংলা নাম (যেমন ক বা খ)"><input name="nameBn" placeholder="ক" className={inputCls} /></Field>
        </ActionForm>
      </section>

      <section className={panelCard}>
        <h2 className="mb-3 text-lg font-extrabold">তৈরি করা শাখাসমূহ</h2>
        {sections?.filter((s) => s.name !== "__none__").length === 0 ? (
          <p className="text-sm text-muted">এখনো কোনো শাখা তৈরি হয়নি। উপরের ‘১ ক্লিকে তৈরি করুন’ বোতামে চাপ দিন।</p>
        ) : (
          <div className="grid gap-2">
            {sections
              ?.filter((s) => s.name !== "__none__")
              .map((s) => (
              <ActionForm key={s.id} action={updateSectionAction} submit="আপডেট" className="grid items-end gap-2 rounded-xl border border-[#E8D49A] bg-white p-3 sm:grid-cols-[1.2fr_1fr_1fr_auto_auto]">
                <input type="hidden" name="id" value={s.id} />
                <div className="pb-2 text-sm font-bold">{classes?.find((c) => c.id === s.class_id)?.name_bn || classes?.find((c) => c.id === s.class_id)?.name}</div>
                <Field label="ইংরেজি"><input name="name" required defaultValue={s.name} className={inputCls} /></Field>
                <Field label="বাংলা"><input name="nameBn" defaultValue={s.name_bn ?? ""} className={inputCls} /></Field>
                <label className="pb-2 text-xs font-bold"><input type="checkbox" name="isActive" defaultChecked={s.is_active} /> সক্রিয়</label>
              </ActionForm>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
