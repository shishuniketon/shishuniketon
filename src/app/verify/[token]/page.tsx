import { ArrowLeft, BadgeCheck, ShieldX } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { digits } from "@/components/home/navbar";
import { PublicPage } from "@/components/public-page";
import { ResultBand } from "@/components/result-ui";
import { getLang } from "@/lib/i18n";
import { findPublishedByToken } from "@/lib/results/public";
import { getSystemConfig } from "@/lib/site/school-config";

export const metadata = { title: "মার্কশিট যাচাই · তারাগঞ্জ শিশু নিকেতন", robots: { index: false } };

async function Check({ params }: PageProps<"/verify/[token]">) {
  const { token } = await params;
  const [lang, s, cfg] = await Promise.all([getLang(), findPublishedByToken(token), getSystemConfig()]);
  const bn = lang === "bn";
  const schoolName = bn ? cfg.schoolNameBn : cfg.schoolNameEn;

  if (!s || s.superseded) {
    return (
      <div className="rounded-2xl border-2 border-danger bg-[#FBEDED] p-6 shadow-sm">
        <p className="flex items-center gap-2 text-xl font-extrabold text-danger">
          <ShieldX aria-hidden />{" "}
          {s?.superseded
            ? bn ? "পুরনো সংস্করণ — বাতিল" : "Superseded — Revoked"
            : bn ? "যাচাই করা যায়নি" : "Could Not Verify"}
        </p>
        <p className="mt-2 text-sm leading-7 text-[#3B2A2A]">
          {s?.superseded
            ? bn
              ? "এই মার্কশিটটি সংশোধিত হয়ে নতুন সংস্করণ প্রকাশিত হয়েছে। তাই এই পুরনো QR কোডটি আর বৈধ নয়।"
              : "A revised version of this marksheet has been published, so this older QR code is no longer valid."
            : bn
              ? "এই কোডের সাথে কোনো প্রকাশিত মার্কশিট মেলেনি, অথবা মার্কশিটটি সংশোধিত হয়ে বাতিল হয়েছে।"
              : "No published marksheet matched this verification code, or it has been revoked."}
        </p>
        <Link href="/results" className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-[#8A6410] hover:underline">
          <ArrowLeft size={15} aria-hidden /> {bn ? "ফলাফল পোর্টালে ফিরে যান" : "Back to Results"}
        </Link>
      </div>
    );
  }
  const status =
    s.status === "pass"
      ? bn ? "উত্তীর্ণ" : "Passed"
      : s.status === "fail"
        ? bn ? "অনুত্তীর্ণ" : "Failed"
        : bn ? "স্থগিত / অসম্পূর্ণ" : "Withheld / Incomplete";

  return (
    <div className="overflow-hidden rounded-2xl border-2 border-[#C8961E] bg-white shadow-sm">
      <div className="bg-[#111111] p-5">
        <p className="flex items-center gap-2 text-xl font-extrabold text-[#F2C230]">
          <BadgeCheck aria-hidden /> {bn ? "প্রকৃত মার্কশিট (যাচাইকৃত)" : "Authentic Marksheet (Verified)"}
        </p>
        <p className="mt-1 text-sm text-white/75">{schoolName} · EIIN: {digits(cfg.eiin, lang)}</p>
      </div>
      <dl className="grid grid-cols-[8rem_1fr] gap-y-2.5 p-6 text-sm sm:text-base">
        <dt className="text-muted">{bn ? "নাম" : "Name"}</dt><dd className="font-bold text-[#111111]">{s.student.name}</dd>
        <dt className="text-muted">{bn ? "শ্রেণি" : "Class"}</dt><dd>{s.className}</dd>
        <dt className="text-muted">{bn ? "রোল" : "Roll"}</dt><dd>{digits(s.student.roll, lang)}</dd>
        <dt className="text-muted">{bn ? "পরীক্ষা" : "Exam"}</dt><dd>{s.exam.name}</dd>
        <dt className="text-muted">{bn ? "ফলাফল" : "Status"}</dt><dd className="font-bold">{status}</dd>
        {s.overall.totalMarks != null && (
          <>
            <dt className="text-muted">{bn ? "মোট নম্বর" : "Total Marks"}</dt>
            <dd className="font-bold">
              {digits(s.overall.totalMarks, lang)}
              {s.overall.fullMarks != null ? ` / ${digits(s.overall.fullMarks, lang)}` : ""}
            </dd>
          </>
        )}
        {s.overall.gpa != null && (
          <>
            <dt className="text-muted">{bn ? "মোট জিপিএ" : "GPA"}</dt>
            <dd className="font-bold">
              {digits(s.overall.gpa.toFixed(2), lang)}
              {s.overall.grade ? ` (${s.overall.grade})` : ""}
            </dd>
          </>
        )}
      </dl>
      <div className="border-t border-[#EFEAD9] bg-[#FDF9EC] px-6 py-3">
        <Link href={`/results/${s.exam.id}/${s.token}`} className="text-sm font-bold text-[#8A6410] hover:underline">
          {bn ? "পূর্ণ মার্কশিট দেখুন →" : "Open full transcript →"}
        </Link>
      </div>
    </div>
  );
}

export default function VerifyPage(props: PageProps<"/verify/[token]">) {
  return (
    <PublicPage bare>
      <ResultBand title="মার্কশিট যাচাই" en="Marksheet Verification" />
      <div className="mx-auto w-full max-w-lg px-4 py-10">
        <Suspense fallback={<p>যাচাই করা হচ্ছে…</p>}>
          <Check {...props} />
        </Suspense>
      </div>
    </PublicPage>
  );
}
