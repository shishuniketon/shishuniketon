import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MarksheetView } from "@/components/marksheet";
import { PrintButton } from "@/components/print-button";
import { getLang } from "@/lib/i18n";
import { findPublishedByToken } from "@/lib/results/public";
import { SCHOOL, siteUrl } from "@/lib/school";
import { getSystemConfig } from "@/lib/site/school-config";

export const metadata = { title: "ফলাফল · তারাগঞ্জ শিশু নিকেতন", robots: { index: false } };

async function Sheet({ params }: PageProps<"/results/[exam]/[token]">) {
  const { exam, token } = await params;
  const [lang, sheet, cfg] = await Promise.all([getLang(), findPublishedByToken(token), getSystemConfig()]);
  if (!sheet || sheet.superseded || sheet.exam.id !== exam) notFound();
  return (
    <>
      <div className="no-print mx-auto mb-5 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9B25A] bg-white/90 px-4 py-3 shadow-sm">
        <div>
          <Link href="/results" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#6B4E0E] underline-offset-2 hover:underline">
            <ArrowLeft aria-hidden size={16} /> {lang === "bn" ? "আবার খুঁজুন" : "Search Another Result"}
          </Link>
          <p className="mt-0.5 text-xs text-muted">
            {lang === "bn"
              ? "ডান পাশের বোতামে চাপ দিয়ে ‘Save as PDF’ নির্বাচন করলে লোগো ও ওয়াটারমার্কসহ A4 PDF সেভ হবে।"
              : "Click Print / Download PDF and choose 'Save as PDF' for an official A4 transcript with logo & watermark."}
          </p>
        </div>
        <PrintButton />
      </div>
      <MarksheetView
        sheet={sheet}
        school={{ name: cfg.schoolNameBn || SCHOOL.name, eiin: cfg.eiin || SCHOOL.eiin, address: cfg.addressBn || SCHOOL.address }}
        verifyUrl={`${siteUrl()}/verify/${token}`}
      />
    </>
  );
}

export default function ResultPage(props: PageProps<"/results/[exam]/[token]">) {
  return (
    <main className="min-h-screen bg-[#F7EFD9] px-2 py-4 sm:px-4 sm:py-8 print:min-h-0 print:bg-white print:p-0">
      <Suspense fallback={<p className="text-center">লোড হচ্ছে…</p>}>
        <Sheet {...props} />
      </Suspense>
    </main>
  );
}
