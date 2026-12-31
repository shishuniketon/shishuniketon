export const instant = false;

import { ActionForm, Field, inputCls } from "@/components/action-form";
import { MediaUploadField } from "@/components/staff/image-upload";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { requireRole, SUPER_ADMIN_ROLES } from "@/lib/auth/session";
import { getSystemConfig } from "@/lib/site/school-config";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createGradeScaleAction, saveSystemConfigAction, setDefaultScaleAction } from "../../super-actions";

export const metadata = { title: "সিস্টেম ও মার্কশিট সেটিংস" };

export default async function SuperSettingsPage() {
  await requireRole(SUPER_ADMIN_ROLES);
  const db = supabaseAdmin();
  const [cfg, scalesRes] = await Promise.all([
    getSystemConfig(),
    db.from("grade_scales").select("id, name, is_default, grade_scale_items ( min_percent, grade, gp, is_fail )").order("created_at"),
  ]);
  const scales = (scalesRes.data ?? []) as unknown as {
    id: string;
    name: string;
    is_default: boolean;
    grade_scale_items: { min_percent: number; grade: string; gp: number; is_fail: boolean }[];
  }[];

  return (
    <main className="grid max-w-4xl gap-8">
      <PageHeader
        title="সিস্টেম, প্রতিষ্ঠান ও মার্কশিট সেটিংস"
        subtitle="প্রতিষ্ঠানের নাম, EIIN, মোবাইল, ইমেইল, মার্কশিটের জলছাপ (Watermark), স্বাক্ষর, গ্রেড স্কেল এবং ফলাফল প্রকাশের নিয়ম এখান থেকে ঠিক করুন।"
        backHref="/staff"
      />

      <ActionForm action={saveSystemConfigAction} submit="সিস্টেম সেটিংস সংরক্ষণ করুন" className={`${panelCard} grid gap-4`}>
        <h2 className="text-lg font-extrabold">১. বিদ্যালয়ের মূল তথ্য (সারা সাইট, রসিদ ও মার্কশিটে দেখাবে)</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="বিদ্যালয়ের নাম (বাংলা) *"><input name="schoolNameBn" required defaultValue={cfg.schoolNameBn} className={inputCls} /></Field>
          <Field label="বিদ্যালয়ের নাম (English) *"><input name="schoolNameEn" required defaultValue={cfg.schoolNameEn} className={inputCls} /></Field>
          <Field label="EIIN নম্বর *"><input name="eiin" required defaultValue={cfg.eiin} className={inputCls} /></Field>
          <Field label="অফিশিয়াল ইমেইল *"><input name="email" type="email" required defaultValue={cfg.email} className={inputCls} /></Field>
          <Field label="ঠিকানা (বাংলা) *"><input name="addressBn" required defaultValue={cfg.addressBn} className={inputCls} /></Field>
          <Field label="ঠিকানা (English) *"><input name="addressEn" required defaultValue={cfg.addressEn} className={inputCls} /></Field>
          <Field label="ফোন নম্বরসমূহ (কমা দিয়ে আলাদা করুন)"><input name="phones" defaultValue={cfg.phones.join(", ")} className={inputCls} /></Field>
          <Field label="ফুটার কপিরাইট লেখা"><input name="copyright" defaultValue={cfg.copyright} className={inputCls} /></Field>
        </div>

        <hr className="border-line" />
        <h2 className="text-lg font-extrabold">২. মার্কশিট ডিজাইন ও স্বাক্ষর</h2>
        <Field label="মার্কশিট জলছাপ (Watermark) লেখা — ফাঁকা রাখলে লোগো/নাম দেখাবে">
          <input name="watermarkText" defaultValue={cfg.watermarkText ?? ""} placeholder={cfg.schoolNameBn} className={inputCls} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="প্রধান শিক্ষকের স্বাক্ষরের শিরোনাম"><input name="headSignatureLabel" defaultValue={cfg.headSignatureLabel} className={inputCls} /></Field>
          <Field label="শ্রেণি শিক্ষকের স্বাক্ষরের শিরোনাম"><input name="classTeacherSignatureLabel" defaultValue={cfg.classTeacherSignatureLabel} className={inputCls} /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <MediaUploadField name="headSignatureUrl" label="প্রধান শিক্ষকের স্বাক্ষরের ছবি (ঐচ্ছিক)" defaultValue={cfg.headSignatureUrl} folder="signatures" />
          <MediaUploadField name="classTeacherSignatureUrl" label="শ্রেণি শিক্ষকের স্বাক্ষরের ছবি (ঐচ্ছিক)" defaultValue={cfg.classTeacherSignatureUrl} folder="signatures" />
        </div>

        <hr className="border-line" />
        <h2 className="text-lg font-extrabold">৩. পরীক্ষা ও ফলাফল নিয়ম</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="ডিফল্ট পাস শতাংশ (%)"><input name="defaultPassPercent" type="number" min="0" max="100" defaultValue={cfg.defaultPassPercent} className={inputCls} /></Field>
          <Field label="মেধা তালিকা সমান হলে অগ্রাধিকার (Tie-breaker)">
            <select name="tieBreakerOrder" defaultValue={cfg.tieBreakerOrder} className={inputCls}>
              <option value="marks_gpa_roll">আগে মোট নম্বর → তারপর জিপিএ → তারপর রোল</option>
              <option value="gpa_marks_roll">আগে জিপিএ → তারপর মোট নম্বর → তারপর রোল</option>
            </select>
          </Field>
        </div>
        <div className="grid gap-2 text-sm font-semibold">
          <label><input type="checkbox" name="defaultFourthSubject" defaultChecked={cfg.defaultFourthSubject} /> ৪র্থ বিষয়ের বোনাস পয়েন্ট (২.০০-এর বেশি) মূল জিপিএ-তে যোগ হবে</label>
          <label><input type="checkbox" name="defaultAllowDecimal" defaultChecked={cfg.defaultAllowDecimal} /> ডিফল্টভাবে দশমিক নম্বর (যেমন ৭.৫) অনুমোদিত</label>
          <label><input type="checkbox" name="requireResultVerification" defaultChecked={cfg.requireResultVerification} /> পাবলিক ফলাফল খোঁজার সময় রোল ছাড়াও শিক্ষার্থী আইডি যাচাই চাইবে</label>
          <label><input type="checkbox" name="withholdResultOnFeeDue" defaultChecked={cfg.withholdResultOnFeeDue} /> ফি বকেয়া থাকলে স্বয়ংক্রিয়ভাবে ফলাফল স্থগিত রাখবে (সতর্কভাবে চালু করুন)</label>
        </div>
      </ActionForm>

      {/* Grade Scales */}
      <section className={panelCard}>
        <h2 className="text-lg font-extrabold">৪. গ্রেড স্কেল ব্যবস্থাপনা</h2>
        <div className="mt-3 grid gap-3">
          {scales.map((sc) => (
            <div key={sc.id} className="rounded-xl border border-[#E8D49A] bg-white p-4 text-sm">
              <div className="flex items-center justify-between">
                <p className="font-extrabold">
                  {sc.name}
                  {sc.is_default && <span className="ml-2 rounded-full bg-[#111111] px-2.5 py-0.5 text-xs text-[#F2C230]">ডিফল্ট</span>}
                </p>
                {!sc.is_default && (
                  <form action={setDefaultScaleAction}>
                    <input type="hidden" name="scaleId" value={sc.id} />
                    <button className="font-bold text-[#6B4E0E] underline">ডিফল্ট করুন</button>
                  </form>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                {[...sc.grade_scale_items]
                  .sort((a, b) => Number(b.min_percent) - Number(a.min_percent))
                  .map((g) => (
                    <span key={g.grade} className="rounded border border-[#D9C58F] bg-[#FDF9EC] px-2 py-1">
                      {g.min_percent}%+ : <b>{g.grade}</b> ({Number(g.gp).toFixed(2)})
                    </span>
                  ))}
              </div>
            </div>
          ))}
        </div>

        <ActionForm action={createGradeScaleAction} submit="নতুন গ্রেড স্কেল যোগ করুন" className="mt-5 grid gap-3 border-t border-line pt-4">
          <h3 className="text-sm font-extrabold">নতুন কাস্টম গ্রেড স্কেল তৈরি করুন</h3>
          <Field label="স্কেলের নাম *"><input name="name" required placeholder="Primary Custom Scale" className={inputCls} /></Field>
          <Field label="প্রতি লাইনে সর্বনিম্ন_শতাংশ,গ্রেড,জিপিএ লিখুন">
            <textarea
              name="bands"
              rows={5}
              defaultValue={"80,A+,5.00\n70,A,4.00\n60,A-,3.50\n50,B,3.00\n40,C,2.00\n33,D,1.00\n0,F,0.00"}
              className="mt-1 block w-full border border-[#D9C58F] bg-white p-2 font-mono text-xs"
            />
          </Field>
        </ActionForm>
      </section>
    </main>
  );
}
