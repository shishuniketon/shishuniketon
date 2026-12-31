export const instant = false;

import Link from "next/link";
import { PageHeader, panelCard } from "@/components/staff/ui";
import { requireRole, STAFF_ROLES } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { markNotificationsRead } from "../actions";

export const metadata = { title: "বিজ্ঞপ্তি" };

export default async function NotificationsPage() {
  await requireRole(STAFF_ROLES);
  const db = await supabaseServer();
  const res = await db.from("notifications").select("id, title, body, link, is_read, created_at").order("created_at", { ascending: false }).limit(50);
  const data = res.error ? [] : (res.data ?? []);

  return (
    <main className="grid max-w-3xl gap-6">
      <PageHeader
        title="বিজ্ঞপ্তি (Notifications)"
        subtitle="নম্বর জমার রিমাইন্ডার, অনুরোধের ফলাফল এবং সিস্টেমের গুরুত্বপূর্ণ সতর্কতা এখানে দেখা যাবে।"
        backHref="/staff"
        actions={
          <form action={markNotificationsRead}>
            <button className="rounded-lg border border-[#C8961E] bg-white px-4 py-2 text-sm font-bold hover:bg-[#F2DA94]">সব পড়া হয়েছে চিহ্নিত করুন</button>
          </form>
        }
      />

      <section className={panelCard}>
        <ul className="grid gap-2">
          {data.map((n) => (
            <li key={n.id} className={`rounded-xl border p-3.5 text-sm ${n.is_read ? "border-line bg-white/60 text-muted" : "border-[#C8961E] bg-white font-semibold"}`}>
              {n.link ? <Link href={n.link} className="font-bold text-[#6B4E0E] underline">{n.title}</Link> : n.title}
              {n.body && <p className="mt-1 text-xs font-normal text-[#4A4535]">{n.body}</p>}
            </li>
          ))}
          {data.length === 0 && <li className="text-sm text-muted">কোনো বিজ্ঞপ্তি নেই।</li>}
        </ul>
      </section>
    </main>
  );
}
