export const instant = false;

import { ActionForm, Field, inputCls } from "@/components/action-form";
import { MediaUploadField } from "@/components/staff/image-upload";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import type { HomeSettings } from "@/lib/site/home";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { saveHomeSettings } from "../../actions";

export const metadata = { title: "হোমপেজ ও লোগো সম্পাদনা" };

export default async function HomeEditor() {
  await requireRole(ADMIN_ROLES);
  let v: HomeSettings = {};
  let missingTable = false;
  try {
    const { data, error } = await supabaseAdmin().from("site_settings").select("value").eq("key", "home").maybeSingle();
    if (error) missingTable = true;
    else v = (data?.value ?? {}) as HomeSettings;
  } catch {
    missingTable = true;
  }
  const area = "mt-1 block w-full border border-[#D9C58F] bg-white p-2";

  return (
    <main className="grid max-w-3xl gap-6">
      <PageHeader
        title="হোমপেজ, লোগো ও প্রধান শিক্ষকের বাণী"
        subtitle="কোড ছাড়াই ওয়েবসাইটের লোগো, প্রচ্ছদের ছবি, লেখা, পরিসংখ্যান ও প্রধান শিক্ষকের বার্তা বদলান। ছবি সরাসরি আপনার কম্পিউটার বা ফোন থেকে বাছুন।"
        backHref="/staff"
      />

      {missingTable ? (
        <p className={panelCard}>CMS টেবিল (<code>0003_operations.sql</code>) এখনো ডাটাবেসে তৈরি হয়নি।</p>
      ) : (
        <ActionForm action={saveHomeSettings} submit="হোমপেজ সংরক্ষণ করুন" className={`${panelCard} grid gap-4`}>
          <p className="text-xs text-muted">কোনো ঘর ফাঁকা রাখলে ডিফল্ট লেখা দেখাবে। সংরক্ষণ করলেই মূল ওয়েবসাইটে সাথে সাথে আপডেট হয়ে যাবে।</p>

          <MediaUploadField name="logo" label="বিদ্যালয়ের লোগো" defaultValue={v.logo} folder="logo" hint="সব পৃষ্ঠা ও মার্কশিটে এই লোগো দেখা যাবে।" />
          <MediaUploadField name="heroImage" label="হোমপেজের প্রধান ছবি (স্কুল ভবন / ক্যাম্পাস)" defaultValue={v.heroImage} folder="hero" />

          <Field label="প্রধান শিরোনাম"><input name="heroTitle" defaultValue={v.heroTitle} placeholder="জ্ঞানের আলোয় গড়ি ভবিষ্যৎ" className={inputCls} /></Field>
          <Field label="শিরোনামের নিচের লেখা"><textarea name="heroSubtitle" rows={2} defaultValue={v.heroSubtitle} className={area} /></Field>

          <hr className="border-line" />
          <h2 className="text-base font-extrabold">প্রধান শিক্ষকের বার্তা</h2>
          <Field label="প্রধান শিক্ষকের নাম"><input name="headName" defaultValue={v.headName} className={inputCls} /></Field>
          <Field label="পদবি"><input name="headTitle" defaultValue={v.headTitle} placeholder="প্রধান শিক্ষক" className={inputCls} /></Field>
          <MediaUploadField name="headPhoto" label="প্রধান শিক্ষকের ছবি" defaultValue={v.headPhoto} folder="head" />
          <Field label="বাণী / বার্তা"><textarea name="headMessage" rows={6} defaultValue={v.headMessage} className={area} /></Field>

          <hr className="border-line" />
          <h2 className="text-base font-extrabold">সংখ্যা ও সামাজিক মাধ্যম</h2>
          <p className="text-xs text-muted">সংখ্যা ফাঁকা রাখলে ডাটাবেসের আসল সংখ্যা দেখাবে। চাইলে নিজেও যেমন ‘১,২০০+’ বা ‘৯৮%’ লিখতে পারেন।</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="শিক্ষার্থী সংখ্যা"><input name="statStudents" defaultValue={v.statStudents} className={inputCls} /></Field>
            <Field label="শিক্ষক সংখ্যা"><input name="statFaculty" defaultValue={v.statFaculty} className={inputCls} /></Field>
            <Field label="পাসের হার"><input name="statPass" defaultValue={v.statPass} className={inputCls} /></Field>
          </div>
          <Field label="Facebook পেজ লিংক"><input name="facebook" defaultValue={v.facebook} placeholder="https://facebook.com/..." className={inputCls} /></Field>
          <Field label="YouTube চ্যানেল লিংক"><input name="youtube" defaultValue={v.youtube} placeholder="https://youtube.com/..." className={inputCls} /></Field>
          <Field label="Instagram লিংক"><input name="instagram" defaultValue={v.instagram} className={inputCls} /></Field>
          <Field label="Google Maps এম্বেড লিংক"><input name="mapEmbed" defaultValue={v.mapEmbed} placeholder="https://www.google.com/maps/embed..." className={inputCls} /></Field>

          <hr className="border-line" />
          <fieldset className="grid gap-2 text-sm font-semibold">
            <legend className="mb-1 font-extrabold">হোমপেজে কোন কোন অংশ দেখাবে?</legend>
            <label><input type="checkbox" name="showStats" defaultChecked={v.showStats !== false} /> এক নজরে (সংখ্যা)</label>
            <label><input type="checkbox" name="showFaculty" defaultChecked={v.showFaculty !== false} /> শিক্ষকবৃন্দ</label>
            <label><input type="checkbox" name="showEvents" defaultChecked={v.showEvents !== false} /> আসন্ন অনুষ্ঠান</label>
            <label><input type="checkbox" name="showGallery" defaultChecked={v.showGallery !== false} /> ক্যাম্পাস গ্যালারি</label>
          </fieldset>
        </ActionForm>
      )}
    </main>
  );
}
