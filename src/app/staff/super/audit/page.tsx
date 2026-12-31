export const instant = false;

import { PageHeader, panelCard } from "@/components/staff/ui";
import { requireRole, SUPER_ADMIN_ROLES } from "@/lib/auth/session";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "কাজের ইতিহাস (Audit Log)" };

const TABLE_BN: Record<string, string> = {
  mark_entries: "নম্বর এন্ট্রি",
  results: "ফলাফল",
  profiles: "ব্যবহারকারী",
  students: "শিক্ষার্থী",
  guardians: "অভিভাবক",
  teachers: "শিক্ষক",
  enrollments: "ভর্তি / রোল",
  exams: "পরীক্ষা",
  payments: "ফি আদায়",
  fee_invoices: "ফি বিল",
  ledger_entries: "আয়-ব্যয় খাতা",
  notices: "নোটিশ",
  site_settings: "হোমপেজ সেটিংস",
  system_settings: "সিস্টেম সেটিংস",
  routines: "রুটিন",
  change_requests: "অনুরোধ",
};

const ACTION_BN: Record<string, string> = {
  INSERT: "নতুন যোগ",
  UPDATE: "পরিবর্তন",
  DELETE: "মুছে ফেলা",
};

export default async function AuditPage({ searchParams }: PageProps<"/staff/super/audit">) {
  await requireRole(SUPER_ADMIN_ROLES);
  const q = await searchParams;
  const tableFilter = typeof q.table === "string" ? q.table : "";
  const db = supabaseAdmin();

  let query = db.from("audit_logs").select("id, at, actor, table_name, row_id, action, old_data, new_data").order("at", { ascending: false }).limit(120);
  if (tableFilter) query = query.eq("table_name", tableFilter);

  const [{ data: logs }, { data: profiles }] = await Promise.all([
    query,
    db.from("profiles").select("id, full_name, role"),
  ]);
  const actorMap = new Map((profiles ?? []).map((p) => [p.id, `${p.full_name} (${p.role})`]));

  return (
    <main className="grid max-w-6xl gap-6">
      <PageHeader
        title="কাজের ইতিহাস (Audit Log)"
        subtitle="সিস্টেমে কে, কখন, কোন তথ্য যোগ বা পরিবর্তন করেছেন তার সম্পূর্ণ অপরিবর্তনীয় রেকর্ড। শুধুমাত্র সুপার অ্যাডমিন এটি দেখতে পারেন।"
        backHref="/staff"
      />

      <section className={panelCard}>
        <form className="flex flex-wrap items-center gap-3">
          <select name="table" defaultValue={tableFilter} className="h-10 border border-[#D9C58F] bg-white px-3 text-sm">
            <option value="">সব ধরনের কাজ</option>
            {Object.entries(TABLE_BN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button className="h-10 rounded-lg bg-[#111111] px-5 text-sm font-bold text-[#F2C230]">দেখুন</button>
        </form>
      </section>

      <section className={panelCard}>
        <div className="overflow-x-auto">
          <table className="w-full bg-white text-xs sm:text-sm">
            <thead>
              <tr>
                <th className="border p-2.5 text-left">সময়</th>
                <th className="border p-2.5 text-left">কে করেছেন</th>
                <th className="border p-2.5 text-left">বিষয়</th>
                <th className="border p-2.5 text-left">কাজ</th>
                <th className="border p-2.5 text-left">বিস্তারিত (পুরনো → নতুন)</th>
              </tr>
            </thead>
            <tbody>
              {logs?.map((l) => (
                <tr key={l.id}>
                  <td className="border p-2.5 whitespace-nowrap text-xs">
                    {new Date(l.at).toLocaleString("bn-BD", { timeZone: "Asia/Dhaka", dateStyle: "short", timeStyle: "short" })}
                  </td>
                  <td className="border p-2.5 font-semibold">{l.actor ? actorMap.get(l.actor) ?? l.actor.slice(0, 8) : "সিস্টেম"}</td>
                  <td className="border p-2.5 font-bold">{TABLE_BN[l.table_name] ?? l.table_name}</td>
                  <td className="border p-2.5">{ACTION_BN[l.action] ?? l.action}</td>
                  <td className="border p-2.5 max-w-md">
                    <details>
                      <summary className="cursor-pointer font-semibold text-[#6B4E0E]">তথ্য দেখুন</summary>
                      <pre className="mt-2 max-h-48 overflow-auto rounded bg-[#FDF9EC] p-2 text-[11px]">
                        {JSON.stringify({ old: l.old_data, new: l.new_data }, null, 2)}
                      </pre>
                    </details>
                  </td>
                </tr>
              ))}
              {logs?.length === 0 && (
                <tr><td colSpan={5} className="border p-6 text-center text-muted">কোনো ইতিহাস পাওয়া যায়নি।</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
