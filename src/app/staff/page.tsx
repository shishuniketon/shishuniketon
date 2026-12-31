export const instant = false;

import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Circle,
  ClipboardList,
  DatabaseBackup,
  GraduationCap,
  HelpCircle,
  Inbox,
  Megaphone,
  Rocket,
  Settings,
  ShieldCheck,
  UserPlus,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { ADMIN_ROLES, requireRole, STAFF_ROLES, SUPER_ADMIN_ROLES } from "@/lib/auth/session";
import { examAnalytics } from "@/lib/services/workflow";
import { checkDbModules } from "@/lib/site/school-config";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const metadata = { title: "ড্যাশবোর্ড" };

const bn = (n: number | string) => String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

async function safeCount(fn: () => PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
  try {
    const r = await fn();
    return r.error ? 0 : (r.count ?? 0);
  } catch {
    return 0;
  }
}

export default async function StaffHome() {
  const s = await requireRole(STAFF_ROLES);
  const db = supabaseAdmin();
  const admin = ADMIN_ROLES.includes(s.role);
  const superAdmin = SUPER_ADMIN_ROLES.includes(s.role);
  const today = new Date().toISOString().slice(0, 10);

  const [
    modStatus,
    sectionsCount,
    subjectsCount,
    studentsCount,
    teachersCount,
    examsCount,
    pendingReqs,
    pendingAdmissions,
    todayAbsent,
    latestExamRes,
  ] = await Promise.all([
    checkDbModules(),
    safeCount(() => db.from("sections").select("id", { count: "exact", head: true }).eq("is_active", true)),
    safeCount(() => db.from("subjects").select("id", { count: "exact", head: true }).eq("is_active", true)),
    safeCount(() => db.from("students").select("id", { count: "exact", head: true }).eq("is_active", true)),
    safeCount(() => db.from("teachers").select("id", { count: "exact", head: true }).eq("is_active", true)),
    safeCount(() => db.from("exams").select("id", { count: "exact", head: true })),
    safeCount(() => db.from("change_requests").select("id", { count: "exact", head: true }).eq("status", "pending")),
    safeCount(() => db.from("admission_applications").select("id", { count: "exact", head: true }).in("status", ["submitted", "under_review"])),
    safeCount(() => db.from("attendance").select("id", { count: "exact", head: true }).eq("on_date", today).eq("status", "absent")),
    db.from("exams").select("id, name, name_bn, status").in("status", ["approved", "published"]).order("updated_at", { ascending: false }).limit(1),
  ]);

  let logoSet = false;
  try {
    const { data } = await db.from("site_settings").select("value").eq("key", "home").maybeSingle();
    const v = (data?.value ?? {}) as { logo?: string; heroTitle?: string };
    logoSet = !!(v.logo || v.heroTitle);
  } catch {
    logoSet = false;
  }

  const latestExam = latestExamRes.data?.[0];
  const analytics = latestExam ? await examAnalytics(db, latestExam.id).catch(() => null) : null;

  const setupSteps = [
    { done: sectionsCount > 0, title: "১. শাখা তৈরি করুন (যেমন: ক / A)", desc: "এক ক্লিকে সব শ্রেণিতে ‘ক’ শাখা তৈরি করা যায়।", href: "/staff/setup/sections", btn: "শাখা সেটআপ" },
    { done: subjectsCount > 0, title: "২. শ্রেণির বিষয় যোগ করুন", desc: "এক ক্লিকে প্রস্তাবিত বিষয় বা নিজের মতো বিষয় যোগ করুন।", href: "/staff/setup/subjects", btn: "বিষয় যোগ করুন" },
    { done: teachersCount > 0, title: "৩. শিক্ষক যোগ ও দায়িত্ব দিন", desc: "শিক্ষকের অ্যাকাউন্ট বানিয়ে শ্রেণি-বিষয় বুঝিয়ে দিন।", href: "/staff/setup/teachers", btn: "শিক্ষক সেটআপ" },
    { done: studentsCount > 0, title: "৪. শিক্ষার্থী ভর্তি / আমদানি করুন", desc: "একে একে ফর্ম পূরণ করে বা Excel ফাইল আপলোড করে যোগ করুন।", href: "/staff/setup/students", btn: "শিক্ষার্থী যোগ করুন" },
    { done: examsCount > 0, title: "৫. প্রথম পরীক্ষা তৈরি করুন", desc: "পরীক্ষা তৈরি করে নম্বর সংগ্রহ ও মার্কশিট প্রকাশ করুন।", href: "/staff/exams", btn: "পরীক্ষা তৈরি করুন" },
  ];
  const doneCount = setupSteps.filter((x) => x.done).length;

  const quickActions = admin
    ? [
        { href: "/staff/exams/quick", icon: Rocket, title: "দ্রুত রেজাল্ট ও লাইভ প্রকাশ", sub: "ইউজার না থাকলেও নাম-রোল-বিষয় দিয়ে সরাসরি লাইভ" },
        { href: "/staff/attendance", icon: CalendarCheck, title: "আজকের হাজিরা", sub: "কে আসেনি শুধু টিক দিন", badge: todayAbsent > 0 ? `${bn(todayAbsent)} অনুপস্থিত` : undefined },
        { href: "/staff/exams", icon: ClipboardList, title: "পরীক্ষা ও ফলাফল", sub: "নম্বর দিন, অনুমোদন ও প্রকাশ" },
        { href: "/staff/setup/students", icon: GraduationCap, title: "শিক্ষার্থী ও অভিভাবক", sub: "নতুন ভর্তি, তালিকা ও লগইন" },
        { href: "/staff/fees", icon: Wallet, title: "ফি আদায় ও রসিদ", sub: "মাসিক বেতন, বকেয়া ও আয়-ব্যয়" },
        { href: "/staff/admissions", icon: UserPlus, title: "অনলাইন ভর্তি আবেদন", sub: "আবেদন দেখুন ও ভর্তি নিশ্চিত", badge: pendingAdmissions > 0 ? `${bn(pendingAdmissions)}টি নতুন` : undefined },
        { href: "/staff/cms/notices", icon: Megaphone, title: "নোটিশ প্রকাশ", sub: "ওয়েবসাইটে নতুন নোটিশ দিন" },
        { href: "/staff/requests", icon: Inbox, title: "আবেদন ও অনুরোধ", sub: "ছুটি বা নম্বর সংশোধন", badge: pendingReqs > 0 ? `${bn(pendingReqs)}টি বাকি` : undefined },
        { href: "/staff/guide", icon: HelpCircle, title: "কীভাবে চালাবেন?", sub: "নতুনদের জন্য সহজ বাংলা গাইড" },
      ]
    : [
        { href: "/staff/exams/quick", icon: Rocket, title: "দ্রুত রেজাল্ট ও লাইভ প্রকাশ", sub: "শ্রেণি ও শাখা যোগ করে সরাসরি লাইভ প্রকাশ" },
        { href: "/staff/exams", icon: ClipboardList, title: "নম্বর এন্ট্রি ও পরীক্ষা", sub: "অনলাইন টেবিল বা Excel দিয়ে নম্বর দিন" },
        { href: "/staff/attendance", icon: CalendarCheck, title: "আজকের হাজিরা", sub: "১ মিনিটে শ্রেণির উপস্থিতি নিন" },
        { href: "/staff/routines", icon: CalendarClock, title: "আমার ক্লাস রুটিন", sub: "সপ্তাহের রুটিন দেখুন" },
        { href: "/staff/requests", icon: Inbox, title: "ছুটি / সংশোধনের অনুরোধ", sub: "প্রধান শিক্ষকের কাছে আবেদন পাঠান" },
        { href: "/staff/guide", icon: HelpCircle, title: "কীভাবে চালাবেন?", sub: "সহজ বাংলা নির্দেশিকা" },
      ];

  return (
    <main className="grid max-w-6xl gap-7">
      {/* Welcome Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#C8961E] bg-[#111111] p-6 text-white shadow-md md:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#E3BC5C]">
              {superAdmin ? "সুপার অ্যাডমিন নিয়ন্ত্রণ কেন্দ্র" : admin ? "অ্যাডমিন / প্রধান শিক্ষক প্যানেল" : "শিক্ষক প্যানেল"}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-[#F2C230] md:text-3xl">স্বাগতম, {s.fullName}!</h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-6 text-white/80">
              {superAdmin
                ? "আপনি পুরো বিদ্যালয়ের সিস্টেম, অ্যাডমিন অ্যাকাউন্ট, ক্লাস রুটিন, পরীক্ষা, ফি এবং ওয়েবসাইট—সবকিছু এখান থেকে সহজে পরিচালনা করতে পারবেন।"
                : admin
                  ? "বিদ্যালয়ের দৈনন্দিন কাজ, শিক্ষার্থী, পরীক্ষা, ফলাফল, উপস্থিতি এবং ফি এখান থেকে সহজভাবে পরিচালনা করুন।"
                  : "আপনার শ্রেণির হাজিরা নিন এবং পরীক্ষার নম্বর অনলাইনে বা Excel ফাইলে জমা দিন।"}
            </p>
          </div>
          <Link href="/staff/guide" className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#C8961E] px-5 text-sm font-extrabold text-[#111111] shadow hover:bg-[#E3BC5C]">
            <HelpCircle aria-hidden size={18} />
            সহজ ব্যবহার গাইড
          </Link>
        </div>
      </section>

      {/* Missing DB tables alert for Super Admin */}
      {(!modStatus.operationsReady || !modStatus.superAdminReady) && (
        <section role="alert" className="flex items-start gap-3 rounded-2xl border-2 border-danger bg-[#FBEDED] p-5 text-sm text-[#3B1010]">
          <AlertTriangle aria-hidden size={22} className="mt-0.5 shrink-0 text-danger" />
          <div className="grid gap-1">
            <p className="text-base font-extrabold text-danger">ডাটাবেস আপডেট এখনো চালানো হয়নি</p>
            <p className="leading-6">
              কিছু নতুন ফিচারের টেবিল (যেমন: <code>{modStatus.missingTables.slice(0, 5).join(", ")}</code>) এখনো Supabase ডাটাবেসে তৈরি হয়নি।
              Supabase SQL Editor-এ গিয়ে <code>0003_operations.sql</code> ও <code>0004_super_admin_and_routines.sql</code> রান করলেই সব ফিচার চালু হয়ে যাবে।
            </p>
          </div>
        </section>
      )}

      {/* Live Numbers */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "সক্রিয় শিক্ষার্থী", val: bn(studentsCount), href: "/staff/setup/students" },
          { label: "শিক্ষক", val: bn(teachersCount), href: "/staff/setup/teachers" },
          { label: "মোট বিষয়", val: bn(subjectsCount), href: "/staff/setup/subjects" },
          { label: "পরীক্ষা", val: bn(examsCount), href: "/staff/exams" },
          { label: "অপেক্ষমাণ অনুরোধ", val: bn(pendingReqs), href: "/staff/requests", alert: pendingReqs > 0 },
          { label: "নতুন ভর্তি আবেদন", val: bn(pendingAdmissions), href: "/staff/admissions", alert: pendingAdmissions > 0 },
        ].map((c) => (
          <Link key={c.label} href={c.href} className="rounded-2xl border border-[#D9B25A] bg-[#FDF9EC] p-4 shadow-sm transition-colors hover:border-[#111111]">
            <p className="text-xs font-semibold text-[#6B4E0E]">{c.label}</p>
            <p className={`mt-1 text-3xl font-extrabold ${c.alert ? "text-danger" : "text-[#111111]"}`}>{c.val}</p>
          </Link>
        ))}
      </section>

      {/* Step-by-Step Setup Checklist (for beginners) */}
      {admin && (
        <section className="rounded-2xl border-2 border-[#C8961E] bg-[#FDF9EC] p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#111111]">নতুন শুরু? ৫টি সহজ ধাপে স্কুল সেটআপ করুন</h2>
              <p className="text-sm text-[#4A4535]">নিচের প্রতিটি ধাপ ক্রমানুসারে শেষ করলেই আপনার স্কুল পুরোপুরি ডিজিটাল হয়ে যাবে।</p>
            </div>
            <span className="rounded-full bg-[#111111] px-4 py-1.5 text-sm font-extrabold text-[#F2C230]">
              সম্পন্ন: {bn(doneCount)} / {bn(setupSteps.length)}
            </span>
          </div>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#EFEAD9]">
            <div className="h-full rounded-full bg-[#C8961E] transition-all" style={{ width: `${(doneCount / setupSteps.length) * 100}%` }} />
          </div>
          <div className="mt-4 grid gap-2.5 md:grid-cols-2 lg:grid-cols-5">
            {setupSteps.map((st) => (
              <Link
                key={st.href}
                href={st.href}
                className={`flex flex-col justify-between rounded-xl border p-3.5 transition-all ${
                  st.done ? "border-[#D9B25A] bg-white/80" : "border-[#111111] bg-[#FBE9B0]/60 shadow-sm hover:bg-[#FBE9B0]"
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    {st.done ? <CheckCircle2 size={18} className="shrink-0 text-[#8A6410]" /> : <Circle size={18} className="shrink-0 text-[#111111]" />}
                    <span className="text-sm font-extrabold text-[#111111]">{st.title}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-5 text-[#4A4535]">{st.desc}</p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold text-[#6B4E0E]">
                  {st.done ? "দেখুন / সম্পাদনা" : st.btn} <ArrowRight size={13} />
                </span>
              </Link>
            ))}
          </div>
          {!logoSet && (
            <p className="mt-3 text-xs text-[#6B4E0E]">
              টিপস: ওয়েবসাইটে স্কুলের লোগো ও প্রধান শিক্ষকের বাণী যোগ করতে <Link href="/staff/cms/home" className="font-bold underline">হোমপেজ ও লোগো</Link> পাতায় যান।
            </p>
          )}
        </section>
      )}

      {/* Big Friendly Task Tiles */}
      <section>
        <h2 className="mb-3 text-lg font-extrabold text-[#111111]">আজ কী করতে চান? <span className="text-sm font-normal text-[#6B4E0E]">(যেকোনো একটি কার্ডে ক্লিক করুন)</span></h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quickActions.map(({ href, icon: Icon, title, sub, badge }) => (
            <Link
              key={href}
              href={href}
              className="group relative flex items-start gap-3.5 rounded-2xl border border-[#D9B25A] bg-[linear-gradient(160deg,#FDF9EC_0%,#F6E9C3_100%)] p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#111111] hover:shadow-md"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#111111] text-[#F2C230] group-hover:bg-[#C8961E] group-hover:text-[#111111]">
                <Icon aria-hidden size={21} strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <p className="font-extrabold text-[#111111]">{title}</p>
                <p className="mt-0.5 text-xs leading-5 text-[#4A4535]">{sub}</p>
                {badge && <span className="mt-1.5 inline-block rounded-full bg-danger px-2.5 py-0.5 text-[11px] font-bold text-white">{badge}</span>}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Super Admin Exclusive Quick Panel */}
      {superAdmin && (
        <section className="rounded-2xl border border-[#111111] bg-[#111111] p-5 text-white shadow-sm">
          <h2 className="text-lg font-extrabold text-[#F2C230]">সুপার অ্যাডমিন বিশেষ নিয়ন্ত্রণ</h2>
          <p className="mt-1 text-sm text-white/75">নিচের কাজগুলো শুধুমাত্র আপনি (সুপার অ্যাডমিন) করতে পারেন:</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { href: "/staff/routines", icon: CalendarClock, label: "রুটিন তৈরি করুন", sub: "ক্লাস ও পরীক্ষার রুটিন" },
              { href: "/staff/super/users", icon: ShieldCheck, label: "অ্যাডমিন ও ইউজার", sub: "অ্যাডমিন যোগ, পাসওয়ার্ড রিসেট" },
              { href: "/staff/super/settings", icon: Settings, label: "সিস্টেম সেটিংস", sub: "স্বাক্ষর, ওয়াটারমার্ক, গ্রেড" },
              { href: "/staff/super/audit", icon: BookOpen, label: "কাজের ইতিহাস", sub: "কে কখন কী বদলেছে" },
              { href: "/staff/super/backup", icon: DatabaseBackup, label: "ব্যাকআপ ডাউনলোড", sub: "সম্পূর্ণ Excel / JSON ব্যাকআপ" },
            ].map(({ href, icon: Icon, label, sub }) => (
              <Link key={href} href={href} className="rounded-xl border border-[#C8961E]/40 bg-white/[0.06] p-3.5 transition-colors hover:border-[#F2C230] hover:bg-white/[0.12]">
                <Icon aria-hidden size={20} className="text-[#F2C230]" />
                <p className="mt-2 text-sm font-bold text-white">{label}</p>
                <p className="mt-0.5 text-xs text-white/65">{sub}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Analytics Preview */}
      {admin && analytics && analytics.total > 0 && latestExam && (
        <section className="rounded-2xl border border-[#D9B25A] bg-[#FDF9EC] p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-[#111111]">সর্বশেষ ফলাফল বিশ্লেষণ · {latestExam.name_bn || latestExam.name}</h2>
              <p className="text-sm text-[#4A4535]">
                মোট পরীক্ষার্থী: <b>{bn(analytics.total)}</b> · উত্তীর্ণ: <b>{bn(analytics.pass)}</b> · অনুত্তীর্ণ: <b className="text-danger">{bn(analytics.fail)}</b> · পাসের হার: <b>{bn(analytics.passRate)}%</b>
              </p>
            </div>
            <Link href={`/staff/exams/${latestExam.id}`} className="text-sm font-bold text-[#6B4E0E] underline">বিস্তারিত দেখুন →</Link>
          </div>
          {analytics.subjects.length > 0 && (
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {analytics.subjects.slice(0, 4).map((sub) => (
                <div key={sub.name} className="rounded-xl border border-[#E8D49A] bg-white p-3 text-sm">
                  <p className="font-bold text-[#111111]">{sub.name}</p>
                  <p className="mt-1 text-xs text-[#4A4535]">পাসের হার: <b className={sub.passRate < 60 ? "text-danger" : "text-[#8A6410]"}>{bn(sub.passRate)}%</b> · গড়: {bn(sub.avgPercent)}%</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
