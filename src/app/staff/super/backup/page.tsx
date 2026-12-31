export const instant = false;

import { DatabaseBackup, Download, FileSpreadsheet } from "lucide-react";
import { PageHeader, panelCard, QuickTip } from "@/components/staff/ui";
import { requireRole, SUPER_ADMIN_ROLES } from "@/lib/auth/session";

export const metadata = { title: "ব্যাকআপ ও এক্সপোর্ট" };

const DELIMITED_TABLES = [
  { key: "students", label: "শিক্ষার্থী তালিকা" },
  { key: "teachers", label: "শিক্ষক তালিকা" },
  { key: "results", label: "পরীক্ষার ফলাফল" },
  { key: "ledger", label: "আয়-ব্যয় খাতা" },
] as const;

export default async function BackupPage() {
  await requireRole(SUPER_ADMIN_ROLES);
  return (
    <main className="grid max-w-4xl gap-8">
      <PageHeader
        title="ব্যাকআপ ও ডাটা এক্সপোর্ট"
        subtitle="যেকোনো সময় ১ ক্লিকে বিদ্যালয়ের সকল শিক্ষার্থী, শিক্ষক, পরীক্ষার ফলাফল ও হিসাব-নিকাশের সম্পূর্ণ কপি নিজের কম্পিউটারে সংরক্ষণ করে রাখুন।"
        backHref="/staff"
      />

      <QuickTip title="কখন ব্যাকআপ নেবেন?">
        প্রতিটি পরীক্ষার ফলাফল প্রকাশের পর অথবা প্রতি মাসের শেষে অন্তত একবার Excel, CSV, অথবা JSON ব্যাকআপ নামিয়ে নিজের কম্পিউটার বা Google Drive-এ সেভ করে রাখা ভালো। ডাউনলোড করা সব স্প্রেডশিট ফাইল কোনো পাসওয়ার্ড ছাড়াই সরাসরি এডিট করা যায়।
      </QuickTip>

      <div className="grid gap-6 md:grid-cols-2">
        <section className={`${panelCard} flex flex-col justify-between gap-4`}>
          <div>
            <FileSpreadsheet size={32} className="text-[#8A6410]" />
            <h2 className="mt-3 text-xl font-extrabold">১. Excel রিপোর্ট ডাউনলোড (.xlsx)</h2>
            <p className="mt-1 text-sm leading-6 text-[#4A4535]">
              সকল সক্রিয় শিক্ষার্থী, শিক্ষক, পরীক্ষার ফলাফল এবং আয়-ব্যয় খাতা আলাদা আলাদা শীটে সাজানো থাকবে। Microsoft Excel বা Google Sheets-এ সরাসরি এডিট করা যাবে।
            </p>
          </div>
          <a
            href="/staff/super/backup/export?format=xlsx"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#111111] px-5 text-sm font-bold text-[#F2C230] hover:bg-[#2B2A25]"
          >
            <FileSpreadsheet size={18} /> Excel ব্যাকআপ ডাউনলোড করুন
          </a>
        </section>

        <section className={`${panelCard} flex flex-col justify-between gap-4`}>
          <div>
            <DatabaseBackup size={32} className="text-[#8A6410]" />
            <h2 className="mt-3 text-xl font-extrabold">২. সম্পূর্ণ ডাটাবেস ব্যাকআপ (.json)</h2>
            <p className="mt-1 text-sm leading-6 text-[#4A4535]">
              সিস্টেমের সব টেবিলের (ক্লাস, বিষয়, নম্বর, রুটিন, ভর্তি, ফি, সেটিংস) কাঁচা ডিজিটাল ব্যাকআপ। জরুরি অবস্থায় ডেটা পুনরুদ্ধারের জন্য ব্যবহারযোগ্য।
            </p>
          </div>
          <a
            href="/staff/super/backup/export?format=json"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border-2 border-[#111111] bg-white px-5 text-sm font-bold text-[#111111] hover:bg-[#F2DA94]"
          >
            <DatabaseBackup size={18} /> সম্পূর্ণ JSON ব্যাকআপ ডাউনলোড
          </a>
        </section>

        <section className={`${panelCard} md:col-span-2 grid gap-4`}>
          <div>
            <h2 className="text-xl font-extrabold">৩. টেবিল অনুযায়ী CSV ও TSV এক্সপোর্ট</h2>
            <p className="mt-1 text-sm text-[#4A4535]">
              যেকোনো স্প্রেডশিট অ্যাপ বা ফোনে সহজে খোলা ও এডিট করার জন্য UTF-8 বাংলা-সমর্থিত .csv বা .tsv ফাইল নামান।
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {DELIMITED_TABLES.map((t) => (
              <div key={t.key} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D9C58F] bg-white px-4 py-3">
                <span className="text-sm font-bold text-[#111111]">{t.label}</span>
                <div className="flex gap-2">
                  <a
                    href={`/staff/super/backup/export?format=csv&table=${t.key}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#C8961E] bg-[#FDF9EC] px-2.5 py-1 text-xs font-bold text-[#111111] hover:bg-[#F2DA94]"
                  >
                    <Download size={12} /> CSV
                  </a>
                  <a
                    href={`/staff/super/backup/export?format=tsv&table=${t.key}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#C8961E] bg-[#FDF9EC] px-2.5 py-1 text-xs font-bold text-[#111111] hover:bg-[#F2DA94]"
                  >
                    <Download size={12} /> TSV
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
