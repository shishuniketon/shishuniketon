import { ArrowRight, Award, BookOpenCheck, PhoneCall } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AcademicPrograms } from "@/components/home/academic-programs";
import { CampusGallery } from "@/components/home/campus-gallery";
import { FacultySection } from "@/components/home/faculty-section";
import { Footer } from "@/components/home/footer";
import { Hero } from "@/components/home/hero";
import { LangShell } from "@/components/home/lang-shell";
import { MessageAndNotices } from "@/components/home/message-and-notices";
import { Navbar, digits } from "@/components/home/navbar";
import { NoticeTicker } from "@/components/home/notice-ticker";
import { QuickCards } from "@/components/home/quick-cards";
import { StatsBar } from "@/components/home/stats-bar";
import { LoadingSkeleton } from "@/components/loading-screen";
import { getLang, t } from "@/lib/i18n";
import { getHomeData } from "@/lib/site/home";
import { getSystemConfig } from "@/lib/site/school-config";

export default function Home() {
  return (
    <Suspense fallback={<LoadingSkeleton />}>
      <LangShell>
        <HomeContent />
      </LangShell>
    </Suspense>
  );
}

async function HomeContent() {
  const [lang, data, cfg] = await Promise.all([getLang(), getHomeData(), getSystemConfig()]);
  const dict = t(lang);
  const s = data.settings;
  const primaryPhone = cfg.phones[0] ?? "";

  return (
    <>
      <Navbar />
      <NoticeTicker data={data} dict={dict} lang={lang} cfg={cfg} />
      <main>
        <Hero s={s} dict={dict} lang={lang} cfg={cfg} />
        <QuickCards dict={dict} lang={lang} />
        {s.showStats !== false && (
          <div className="mt-14 border-t-[6px] border-[#C8961E]">
            <StatsBar data={data} dict={dict} lang={lang} cfg={cfg} />
          </div>
        )}
        <MessageAndNotices data={data} dict={dict} lang={lang} cfg={cfg} />
        <AcademicPrograms dict={dict} lang={lang} />
        {s.showFaculty !== false && data.faculty.length > 0 && <FacultySection faculty={data.faculty} dict={dict} lang={lang} />}
        {s.showGallery !== false && data.gallery.length > 0 && <CampusGallery items={data.gallery} dict={dict} />}

        {/* Direct service band connecting visitors to results, admissions & helpdesk */}
        <section className="border-t border-[#E8D49A] bg-[#FDF9EC] py-12">
          <div className="mx-auto grid max-w-7xl items-center gap-6 px-4 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <h2 className="text-2xl font-extrabold text-[#111111] md:text-3xl">
                {lang === "bn" ? "অনলাইন সেবা ও সরাসরি যোগাযোগ" : "Digital Services & Direct Contact"}
              </h2>
              <p className="mt-2 max-w-2xl text-base leading-7 text-[#4A4535]">
                {lang === "bn"
                  ? "যেকোনো পরীক্ষার ফলাফল দেখা, QR কোড যাচাই, অনলাইন ভর্তি আবেদন বা শিক্ষাপঞ্জি জানতে পোর্টাল ব্যবহার করুন অথবা বিদ্যালয়ের অফিসে যোগাযোগ করুন।"
                  : "Check published exam results, verify marksheets, apply for admission, or contact the school office directly."}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 lg:justify-end">
              <Link href="/results" className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#111111] px-5 text-sm font-bold text-[#F2C230] shadow-xs hover:bg-[#2A2A2A]">
                <Award size={16} aria-hidden />
                {dict.results}
                <ArrowRight size={15} aria-hidden />
              </Link>
              <Link href="/academics" className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#C8961E] bg-white px-5 text-sm font-bold text-[#6B4E0E] hover:bg-[#F6EAC8]">
                <BookOpenCheck size={16} aria-hidden />
                {dict.academics}
              </Link>
              {primaryPhone && (
                <a href={`tel:${primaryPhone}`} className="inline-flex h-11 items-center gap-2 rounded-lg border border-[#D9B25A] bg-[#F6EAC8] px-5 text-sm font-bold text-[#111111] hover:bg-[#EBD7A7]">
                  <PhoneCall size={15} aria-hidden />
                  {digits(primaryPhone, lang)}
                </a>
              )}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
