export const instant = false;

import { ActionForm, Field, inputCls } from "@/components/action-form";
import { MediaUploadField } from "@/components/staff/image-upload";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { deleteFooterItemAction, galleryOpAction, saveFooterItemAction, saveGalleryItemAction } from "../../super-actions";

export const metadata = { title: "গ্যালারি ও ফুটার" };

export default async function GalleryAndFooterPage() {
  await requireRole(ADMIN_ROLES);
  const db = supabaseAdmin();
  let missingTable = false;
  let items: { id: string; album: string | null; caption: string | null; file_path: string; status: string }[] = [];
  let footerItems: { id: string; label: string; url: string | null; position: number }[] = [];

  try {
    const [gRes, fRes] = await Promise.all([
      db.from("gallery_items").select("id, album, caption, file_path, status").order("position").order("created_at", { ascending: false }),
      db.from("footer_items").select("id, label, url, position").order("position"),
    ]);
    if (gRes.error) missingTable = true;
    else {
      items = gRes.data ?? [];
      footerItems = fRes.data ?? [];
    }
  } catch {
    missingTable = true;
  }

  return (
    <main className="grid max-w-5xl gap-8">
      <PageHeader
        title="ক্যাম্পাস গ্যালারি ও ফুটার লিংক"
        subtitle="বিদ্যালয়ের অনুষ্ঠানের ছবি সরাসরি আপলোড করে গ্যালারিতে দিন এবং ওয়েবসাইটের নিচের (Footer) গুরুত্বপূর্ণ লিংকগুলো সাজান।"
        backHref="/staff"
      />

      {missingTable ? (
        <p className={panelCard}>গ্যালারি টেবিল (<code>0003_operations.sql</code>) এখনো ডাটাবেসে তৈরি হয়নি।</p>
      ) : (
        <>
          <section className={panelCard}>
            <h2 className="text-lg font-extrabold">১. গ্যালারিতে নতুন ছবি যোগ করুন</h2>
            <ActionForm action={saveGalleryItemAction} submit="ছবি গ্যালারিতে যোগ করুন" className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <MediaUploadField name="filePath" label="ছবি বাছুন *" folder="gallery" />
              </div>
              <Field label="অ্যালবামের নাম"><input name="album" defaultValue="ক্যাম্পাস" className={inputCls} /></Field>
              <Field label="ছবির বিবরণ (Caption)"><input name="caption" placeholder="বার্ষিক পুরস্কার বিতরণী অনুষ্ঠান" className={inputCls} /></Field>
              <Field label="ক্রম নম্বর"><input name="position" type="number" defaultValue={1} className={inputCls} /></Field>
              <label className="self-end pb-2 text-sm font-semibold"><input type="checkbox" name="publish" defaultChecked /> ওয়েবসাইটে প্রকাশ করুন</label>
            </ActionForm>

            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <div key={item.id} className="overflow-hidden rounded-xl border border-[#E8D49A] bg-white text-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.file_path} alt={item.caption ?? ""} className="h-40 w-full object-cover" />
                  <div className="p-3">
                    <p className="font-bold">{item.caption || item.album || "ছবি"}</p>
                    <p className="text-xs text-muted">{item.status === "published" ? "প্রকাশিত" : "খসড়া"}</p>
                    <form action={galleryOpAction} className="mt-2 flex gap-3 text-xs font-bold">
                      <input type="hidden" name="id" value={item.id} />
                      <button name="op" value={item.status === "published" ? "unpublish" : "publish"} className="underline">
                        {item.status === "published" ? "লুকান" : "প্রকাশ করুন"}
                      </button>
                      <button name="op" value="delete" className="text-danger underline">মুছুন</button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className={panelCard}>
            <h2 className="text-lg font-extrabold">২. ফুটারে অতিরিক্ত লিংক যোগ করুন</h2>
            <ActionForm action={saveFooterItemAction} submit="ফুটার লিংক যোগ করুন" className="mt-3 grid gap-3 sm:grid-cols-3">
              <Field label="লিংকের নাম *"><input name="label" required placeholder="বিদ্যালয়ের নিয়মাবলী" className={inputCls} /></Field>
              <Field label="লিংক / ঠিকানা *"><input name="url" required placeholder="/p/school-rules" className={inputCls} /></Field>
              <Field label="ক্রম"><input name="position" type="number" defaultValue={1} className={inputCls} /></Field>
            </ActionForm>

            {footerItems.length > 0 && (
              <ul className="mt-4 grid gap-2 text-sm">
                {footerItems.map((f) => (
                  <li key={f.id} className="flex items-center justify-between rounded-lg border border-[#E8D49A] bg-white p-2.5">
                    <span><b>{f.label}</b> → <code className="text-xs">{f.url}</code></span>
                    <form action={deleteFooterItemAction}>
                      <input type="hidden" name="id" value={f.id} />
                      <button className="text-xs font-bold text-danger underline">মুছুন</button>
                    </form>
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
