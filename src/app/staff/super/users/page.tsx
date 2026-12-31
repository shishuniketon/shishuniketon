export const instant = false;

import { ActionForm, Field, inputCls } from "@/components/action-form";
import { PageHeader, panelCard, QuickTip } from "@/components/staff/ui";
import { requireRole, SUPER_ADMIN_ROLES } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { changeUserRoleAction, createAdminAction, resetAnyPasswordAction, toggleUserActiveAction } from "../../super-actions";

export const metadata = { title: "অ্যাডমিন ও ইউজার ব্যবস্থাপনা" };

const ROLE_BN: Record<string, string> = {
  super_admin: "সুপার অ্যাডমিন",
  admin: "অ্যাডমিন (প্রধান শিক্ষক)",
  teacher: "শিক্ষক",
  student: "শিক্ষার্থী",
  guardian: "অভিভাবক",
};

export default async function SuperUsersPage({ searchParams }: PageProps<"/staff/super/users">) {
  const s = await requireRole(SUPER_ADMIN_ROLES);
  const q = await searchParams;
  const roleFilter = typeof q.role === "string" ? q.role : "";
  const db = supabaseAdmin();

  let query = db
    .from("profiles")
    .select("id, role, full_name, email, phone, is_active, must_change_password, created_at")
    .order("role")
    .order("created_at", { ascending: false })
    .limit(200);
  if (roleFilter) query = query.eq("role", roleFilter);
  const { data: users } = await query;

  return (
    <main className="grid max-w-6xl gap-8">
      <PageHeader
        title="অ্যাডমিন ও ইউজার ব্যবস্থাপনা (সুপার অ্যাডমিন)"
        subtitle="নতুন প্রধান শিক্ষক / অ্যাডমিন অ্যাকাউন্ট তৈরি করুন, কারও পাসওয়ার্ড ভুলে গেলে রিসেট করুন অথবা প্রয়োজনে কোনো অ্যাকাউন্ট সাময়িকভাবে বন্ধ করুন।"
        steps={[
          "১. নতুন অ্যাডমিন (যেমন প্রধান শিক্ষক) যোগ করতে ফর্মে নাম, ইমেইল ও ভূমিকা দিয়ে ‘অ্যাকাউন্ট তৈরি করুন’ চাপুন।",
          "২. তৈরি হওয়ার পর স্ক্রিনে একটি অস্থায়ী পাসওয়ার্ড দেখাবে—ওটি সেই ব্যক্তিকে দিন। প্রথমবার লগইনে তিনি নিজে পাসওয়ার্ড ও ২-ধাপের (Authenticator) নিরাপত্তা সেট করবেন।",
          "৩. যেকোনো ব্যবহারকারী পাসওয়ার্ড ভুলে গেলে তার নামের পাশে ‘পাসওয়ার্ড রিসেট’ চাপুন।",
        ]}
        backHref="/staff"
      />

      <QuickTip title="নিরাপত্তা নীতি">
        শুধুমাত্র আপনি (সুপার অ্যাডমিন) নতুন অ্যাডমিন বা সুপার অ্যাডমিন বানাতে এবং ভূমিকা (Role) বদলাতে পারেন। অ্যাডমিন বা শিক্ষকরা নিজেরাই নিজেদের ক্ষমতা বাড়াতে পারবেন না।
      </QuickTip>

      <section className={panelCard}>
        <h2 className="text-lg font-extrabold">১. নতুন অ্যাডমিন / সুপার অ্যাডমিন তৈরি করুন</h2>
        <ActionForm action={createAdminAction} submit="অ্যাকাউন্ট তৈরি করুন" className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="পূর্ণ নাম *"><input name="fullName" required placeholder="যেমন: প্রধান শিক্ষক" className={inputCls} /></Field>
          <Field label="ইমেইল ঠিকানা *"><input name="email" type="email" required placeholder="head@school.com" className={inputCls} /></Field>
          <Field label="মোবাইল নম্বর"><input name="phone" placeholder="01XXXXXXXXX" className={inputCls} /></Field>
          <Field label="ভূমিকা (Role) *">
            <select name="role" className={inputCls}>
              <option value="admin">অ্যাডমিন (প্রধান শিক্ষক)</option>
              <option value="super_admin">সুপার অ্যাডমিন</option>
            </select>
          </Field>
        </ActionForm>
      </section>

      <section className={panelCard}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">২. সিস্টেমের সকল অ্যাকাউন্ট ({users?.length ?? 0} জন)</h2>
          <form className="flex gap-2">
            <select name="role" defaultValue={roleFilter} className="h-10 border border-[#D9C58F] bg-white px-2 text-sm">
              <option value="">সব ভূমিকা</option>
              {Object.entries(ROLE_BN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button className="h-10 rounded-lg bg-[#111111] px-4 text-sm font-bold text-[#F2C230]">দেখুন</button>
          </form>
        </div>

        <div className="mt-4 grid gap-3">
          {users?.map((u) => {
            const isSelf = u.id === s.userId;
            return (
              <div key={u.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm ${u.is_active ? "border-[#E8D49A] bg-white" : "border-line bg-white/60 text-muted"}`}>
                <div>
                  <p className="text-base font-extrabold">
                    {u.full_name}
                    {isSelf && <span className="ml-2 rounded-full bg-[#111111] px-2 py-0.5 text-[11px] text-[#F2C230]">আপনি</span>}
                    <span className="ml-2 rounded-full bg-[#FBE9B0] px-2.5 py-0.5 text-xs font-bold text-[#6B4E0E]">{ROLE_BN[u.role] ?? u.role}</span>
                    {!u.is_active && <span className="ml-2 rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-danger">বন্ধ আছে</span>}
                  </p>
                  <p className="mt-0.5 text-xs text-[#4A4535]">
                    {u.email ? `ইমেইল: ${u.email}` : "মোবাইল/আইডি লগইন"}
                    {u.phone ? ` · মোবাইল: ${u.phone}` : ""}
                    {u.must_change_password ? " · প্রথম লগইনে পাসওয়ার্ড পরিবর্তন বাকি" : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <ActionForm action={resetAnyPasswordAction} submit="পাসওয়ার্ড রিসেট" className="grid gap-1">
                    <input type="hidden" name="userId" value={u.id} />
                  </ActionForm>

                  {!isSelf && ["super_admin", "admin", "teacher"].includes(u.role) && (
                    <form action={changeUserRoleAction} className="flex items-center gap-1.5">
                      <input type="hidden" name="userId" value={u.id} />
                      <select name="role" defaultValue={u.role} className="h-9 border border-[#D9C58F] px-2 text-xs">
                        <option value="teacher">শিক্ষক</option>
                        <option value="admin">অ্যাডমিন</option>
                        <option value="super_admin">সুপার অ্যাডমিন</option>
                      </select>
                      <button className="h-9 rounded border border-[#111111] px-2.5 text-xs font-bold">ভূমিকা বদলান</button>
                    </form>
                  )}

                  {!isSelf && (
                    <form action={toggleUserActiveAction}>
                      <input type="hidden" name="userId" value={u.id} />
                      <input type="hidden" name="active" value={u.is_active ? "false" : "true"} />
                      <button className={`h-9 rounded border px-3 text-xs font-bold ${u.is_active ? "border-danger text-danger" : "border-[#C8961E] text-[#6B4E0E]"}`}>
                        {u.is_active ? "বন্ধ করুন" : "চালু করুন"}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
