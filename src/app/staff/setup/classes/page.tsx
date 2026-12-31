export const instant = false;

import { ActionForm, Field, inputCls } from "@/components/action-form";
import { PageHeader, panelCard, QuickTip } from "@/components/staff/ui";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { addSessionAction } from "../../actions";
import { addClassAction, addGroupAction, setCurrentSessionAction, toggleGroupAction, toggleSessionActiveAction, updateClassAction } from "../../super-actions";

export const metadata = { title: "শিক্ষাবর্ষ, শ্রেণি ও বিভাগ" };

const EVAL_LABELS: Record<string, string> = {
  gpa: "জিপিএ (A+, A, GPA ৫.০০)",
  marks: "শুধু নম্বর (GPA ছাড়া)",
  comment: "মন্তব্যভিত্তিক (প্লে/নার্সারি)",
};

export default async function ClassesSetupPage({ searchParams }: PageProps<"/staff/setup/classes">) {
  await requireRole(ADMIN_ROLES);
  const { error } = await searchParams;
  const db = supabaseAdmin();
  const [{ data: sessions }, { data: classes }, { data: groups }] = await Promise.all([
    db.from("academic_sessions").select("id, name, is_current, is_active").order("name", { ascending: false }),
    db.from("classes").select("id, name, name_bn, display_order, eval_type, is_active").order("display_order"),
    db.from("groups").select("id, name, name_bn, is_active").order("name"),
  ]);

  return (
    <main className="grid max-w-5xl gap-8">
      <PageHeader
        title="শিক্ষাবর্ষ, শ্রেণি ও বিভাগ"
        subtitle="কোন বছরে ক্লাস চলছে, বিদ্যালয়ে কী কী শ্রেণি থাকবে (যেমন KG যোগ করা) এবং প্রতিটি শ্রেণির ফলাফল কীভাবে হিসাব হবে তা এখান থেকে ঠিক করুন।"
        steps={[
          "নতুন বছর শুরু হলে ‘নতুন শিক্ষাবর্ষ যোগ করুন’ থেকে বছর লিখে ‘চলতি সাল’ টিক দিন।",
          "প্লে ও নার্সারি সাধারণত ‘মন্তব্যভিত্তিক’ এবং প্রথম থেকে দশম শ্রেণি ‘জিপিএ’ পদ্ধতিতে থাকে—চাইলে বদলাতে পারবেন।",
          "দরকার হলে ‘নতুন শ্রেণি যোগ করুন’ (যেমন কেজি / KG) বা ‘নতুন বিভাগ যোগ করুন’ ব্যবহার করুন।",
        ]}
        backHref="/staff"
      />

      {typeof error === "string" && <p role="alert" className="rounded-xl border border-danger bg-[#FBEDED] p-3 text-sm font-semibold text-danger">{error}</p>}

      {/* 1. Academic Sessions */}
      <section className={panelCard}>
        <h2 className="text-lg font-extrabold text-[#111111]">১. শিক্ষাবর্ষ (Session / Year)</h2>
        <p className="mt-1 text-sm text-[#4A4535]">যে বছরটিতে ‘চলতি’ ব্যাজ আছে, ভর্তি, হাজিরা ও ফলাফলে সেই বছরটি প্রথমে দেখাবে।</p>
        <ActionForm action={addSessionAction} submit="শিক্ষাবর্ষ যোগ করুন" className="mt-4 grid gap-3 rounded-xl border border-[#E8D49A] bg-white p-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="সালের নাম (যেমন 2026 বা 2027)"><input name="name" required maxLength={20} placeholder="2027" className={inputCls} /></Field>
          <label className="pb-2 text-sm font-semibold"><input type="checkbox" name="isCurrent" /> এটিকে চলতি শিক্ষাবর্ষ করুন</label>
        </ActionForm>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full bg-white text-sm">
            <thead>
              <tr>
                <th className="border p-2.5 text-left">শিক্ষাবর্ষ</th>
                <th className="border p-2.5 text-left">অবস্থা</th>
                <th className="border p-2.5 text-left">কাজ</th>
              </tr>
            </thead>
            <tbody>
              {sessions?.map((s) => (
                <tr key={s.id}>
                  <td className="border p-2.5 font-bold">{s.name}</td>
                  <td className="border p-2.5">
                    {s.is_current ? <span className="rounded-full bg-[#111111] px-2.5 py-0.5 text-xs font-bold text-[#F2C230]">চলতি</span> : s.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                  </td>
                  <td className="border p-2.5">
                    <div className="flex flex-wrap gap-3">
                      {!s.is_current && (
                        <form action={setCurrentSessionAction}>
                          <input type="hidden" name="sessionId" value={s.id} />
                          <button className="font-bold text-[#6B4E0E] underline">চলতি করুন</button>
                        </form>
                      )}
                      {!s.is_current && (
                        <form action={toggleSessionActiveAction}>
                          <input type="hidden" name="sessionId" value={s.id} />
                          <input type="hidden" name="active" value={s.is_active ? "false" : "true"} />
                          <button className="text-xs underline">{s.is_active ? "নিষ্ক্রিয় করুন" : "সক্রিয় করুন"}</button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Classes */}
      <section className={panelCard}>
        <h2 className="text-lg font-extrabold text-[#111111]">২. শ্রেণিসমূহ ও মূল্যায়ন পদ্ধতি</h2>
        <QuickTip title="মূল্যায়ন পদ্ধতি কী?">
          <b>জিপিএ:</b> A+, A ও GPA হিসাব হবে (সাধারণত ১ম–১০ম শ্রেণি)। <b>শুধু নম্বর:</b> শুধু মোট নম্বর ও পাস/ফেল দেখাবে। <b>মন্তব্যভিত্তিক:</b> নম্বরের বদলে শিক্ষকের মন্তব্য দেখাবে (প্লে–নার্সারির জন্য)।
        </QuickTip>
        <ActionForm action={addClassAction} submit="নতুন শ্রেণি যোগ করুন" className="mt-4 grid gap-3 rounded-xl border border-[#E8D49A] bg-white p-4 md:grid-cols-4">
          <Field label="ইংরেজি নাম (যেমন KG)"><input name="name" required placeholder="KG" className={inputCls} /></Field>
          <Field label="বাংলা নাম (যেমন কেজি)"><input name="nameBn" placeholder="কেজি" className={inputCls} /></Field>
          <Field label="ক্রম নম্বর (১, ২, ৩…)"><input name="displayOrder" type="number" defaultValue={13} className={inputCls} /></Field>
          <Field label="মূল্যায়ন ধরন">
            <select name="evalType" className={inputCls}>
              {Object.entries(EVAL_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </ActionForm>

        <div className="mt-5 grid gap-3">
          {classes?.map((c) => (
            <ActionForm key={c.id} action={updateClassAction} submit="আপডেট" className="grid items-end gap-2 rounded-xl border border-[#E8D49A] bg-white p-3 sm:grid-cols-[1fr_1fr_5rem_1.3fr_auto_auto]">
              <input type="hidden" name="id" value={c.id} />
              <Field label="ইংরেজি"><input name="name" required defaultValue={c.name} className={inputCls} /></Field>
              <Field label="বাংলা"><input name="nameBn" defaultValue={c.name_bn ?? ""} className={inputCls} /></Field>
              <Field label="ক্রম"><input name="displayOrder" type="number" defaultValue={c.display_order} className={inputCls} /></Field>
              <Field label="মূল্যায়ন">
                <select name="evalType" defaultValue={c.eval_type} className={inputCls}>
                  {Object.entries(EVAL_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <label className="pb-2 text-xs font-bold"><input type="checkbox" name="isActive" defaultChecked={c.is_active} /> সক্রিয়</label>
            </ActionForm>
          ))}
        </div>
      </section>

      {/* 3. Groups */}
      <section className={panelCard}>
        <h2 className="text-lg font-extrabold text-[#111111]">৩. বিভাগ (নবম–দশম শ্রেণির জন্য)</h2>
        <ActionForm action={addGroupAction} submit="বিভাগ যোগ করুন" className="mt-3 grid gap-3 rounded-xl border border-[#E8D49A] bg-white p-4 sm:grid-cols-2">
          <Field label="ইংরেজি নাম"><input name="name" required placeholder="Vocational" className={inputCls} /></Field>
          <Field label="বাংলা নাম"><input name="nameBn" placeholder="কারিগরি" className={inputCls} /></Field>
        </ActionForm>
        <ul className="mt-4 grid gap-2 sm:grid-cols-3">
          {groups?.map((g) => (
            <li key={g.id} className="flex items-center justify-between rounded-xl border border-[#E8D49A] bg-white p-3 text-sm">
              <span className="font-bold">{g.name_bn || g.name} <span className="text-xs font-normal text-muted">({g.name})</span></span>
              <form action={toggleGroupAction}>
                <input type="hidden" name="groupId" value={g.id} />
                <input type="hidden" name="active" value={g.is_active ? "false" : "true"} />
                <button className="text-xs font-bold underline">{g.is_active ? "সক্রিয়" : "নিষ্ক্রিয়"}</button>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
