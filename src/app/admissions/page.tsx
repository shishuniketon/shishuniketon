import { CalendarCheck, CalendarClock, ClipboardList, FileText, GraduationCap, Phone, Wallet } from "lucide-react";
import Image from "next/image";
import { Suspense } from "react";
import { localHeroSrc } from "@/components/home/hero";
import { digits } from "@/components/home/navbar";
import { PublicPage } from "@/components/public-page";
import { getLang, t, type Lang } from "@/lib/i18n";
import { SCHOOL } from "@/lib/school";
import { getHomeData } from "@/lib/site/home";
import { getAcademicStructure, getOpenAdmission, getPageBody } from "@/lib/site/pages";
import { getSystemConfig } from "@/lib/site/school-config";
import { AdmissionInteractive } from "./apply-form";

export const metadata = { title: "ভর্তি | তারাগঞ্জ শিশু নিকেতন" };

const COPY = {
  bn: {
    titleEn: "Admissions",
    sub: "শিশু শ্রেণি থেকে দশম শ্রেণি (SSC) পর্যন্ত ভর্তি সম্পর্কিত সব তথ্য এক জায়গায়।",
    stepsTitle: "ভর্তির ধাপসমূহ",
    stepsEn: "Admission Process",
    steps: [
      { icon: ClipboardList, bn: "তথ্য জানুন", en: "Get the details", text: "ভর্তির শ্রেণি, নিয়ম ও ফি জেনে নিন।" },
      { icon: FileText, bn: "আবেদন করুন", en: "Apply", text: "নির্ধারিত সময়ের মধ্যে আবেদন জমা দিন।" },
      { icon: GraduationCap, bn: "যাচাই ও নিশ্চিতকরণ", en: "Verification", text: "বিদ্যালয় থেকে আপনার সঙ্গে যোগাযোগ করা হবে।" },
      { icon: CalendarCheck, bn: "ভর্তি সম্পন্ন", en: "Enrolment", text: "প্রয়োজনীয় কাগজপত্র ও ফি জমা দিয়ে ভর্তি চূড়ান্ত করুন।" },
    ],
    detailsTitle: "ভর্তির নিয়ম ও যোগ্যতা",
    detailsEn: "Rules & Eligibility",
    classesTitle: "যেসব শ্রেণিতে ভর্তি চলে",
    classesEn: "Classes offered",
    keyTitle: "গুরুত্বপূর্ণ তারিখ ও ফি",
    opens: "আবেদন শুরু",
    closes: "আবেদনের শেষ তারিখ",
    fee: "আবেদন ফি",
    closed: "বর্তমানে কোনো ভর্তি চলমান নেই",
    ctaTitle: "সরাসরি যোগাযোগ করুন",
    ctaEn: "Contact the school office",
    ctaText: "ভর্তি বা আবেদন নিয়ে যেকোনো প্রশ্ন থাকলে ফোন করুন।",
  },
  en: {
    titleEn: "ভর্তি",
    sub: "Everything about admission, from Play to Class 10 (SSC), in one place.",
    stepsTitle: "Admission Process",
    stepsEn: "ভর্তির ধাপসমূহ",
    steps: [
      { icon: ClipboardList, bn: "Get the details", en: "তথ্য জানুন", text: "Check the classes, rules and fees." },
      { icon: FileText, bn: "Apply", en: "আবেদন করুন", text: "Submit your application before the deadline." },
      { icon: GraduationCap, bn: "Verification", en: "যাচাই ও নিশ্চিতকরণ", text: "The school will contact you." },
      { icon: CalendarCheck, bn: "Enrolment", en: "ভর্তি সম্পন্ন", text: "Submit the required documents and fee to confirm." },
    ],
    detailsTitle: "Rules & Eligibility",
    detailsEn: "ভর্তির নিয়ম ও যোগ্যতা",
    classesTitle: "Classes offered",
    classesEn: "যেসব শ্রেণিতে ভর্তি চলে",
    keyTitle: "Key dates & fee",
    opens: "Applications open",
    closes: "Last date to apply",
    fee: "Application fee",
    closed: "No admission is open right now",
    ctaTitle: "Contact the school office",
    ctaEn: "সরাসরি যোগাযোগ করুন",
    ctaText: "Call us with any question about admission or applying.",
  },
} satisfies Record<Lang, Record<string, unknown>>;

/** DEMO content shown until the admin fills the CMS "admissions" page, an admission cycle and the class list. Real data replaces it automatically. */
const DEMO = {
  rules: {
    bn: "• শিশু শ্রেণি থেকে দশম শ্রেণি পর্যন্ত ভর্তি চলবে।\n• ভর্তির সময় জন্ম নিবন্ধন সনদের কপি ও দুই কপি পাসপোর্ট সাইজ ছবি জমা দিতে হবে।\n• পূর্ববর্তী বিদ্যালয়ের ছাড়পত্র ও শেষ পরীক্ষার ফলাফল আনতে হবে।\n• আসন সীমিত। আবেদনের ভিত্তিতে ভর্তি নিশ্চিত করা হবে।",
    en: "• Admission is open from Play to Class 10.\n• Bring a copy of the birth registration certificate and two passport-size photos.\n• Bring the transfer certificate and last exam result from the previous school.\n• Seats are limited. Admission is confirmed on the basis of applications.",
  },
  classes: {
    bn: ["শিশু", "প্রথম", "দ্বিতীয়", "তৃতীয়", "চতুর্থ", "পঞ্চম", "ষষ্ঠ", "সপ্তম", "অষ্টম", "নবম", "দশম"],
    en: ["Play", "Class 1", "Class 2", "Class 3", "Class 4", "Class 5", "Class 6", "Class 7", "Class 8", "Class 9", "Class 10"],
  },
};
const card = "rounded-2xl border border-[#D9B25A] bg-[linear-gradient(160deg,#FDF9EC_0%,#F6E9C3_100%)] p-7 shadow-sm";

async function Body() {
  const [lang, page, realCycle, data, structure, cfg] = await Promise.all([
    getLang(),
    getPageBody("admissions"),
    getOpenAdmission(),
    getHomeData(),
    getAcademicStructure(),
    getSystemConfig(),
  ]);
  const d = t(lang);
  const cycle = realCycle;
  const c = COPY[lang];
  const other = lang === "bn" ? "en" : "bn";
  const s = data.settings;
  const local = localHeroSrc();
  const photo = s.heroImage ? { src: s.heroImage, remote: true } : local ? { src: local, remote: false } : null;
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(lang === "bn" ? "bn-BD" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  const className = (x: { name: string; name_bn: string | null }) => (lang === "bn" && x.name_bn ? x.name_bn : x.name);

  const key: { icon: typeof Wallet; label: string; value: string }[] = cycle
    ? [
        { icon: CalendarClock, label: c.opens as string, value: fmt(cycle.opens_on) },
        { icon: CalendarCheck, label: c.closes as string, value: fmt(cycle.closes_on) },
        ...(Number(cycle.fee) > 0 ? [{ icon: Wallet, label: c.fee as string, value: `${cycle.fee} ${d.taka}` }] : []),
      ]
    : [];

  return (
    <>
      {/* Banner */}
      <section className="relative overflow-hidden bg-[#111111]">
        <span aria-hidden className="absolute inset-y-0 right-0 hidden w-[48%] bg-[linear-gradient(135deg,#F2DA94_0%,#E3BC5C_55%,#EDCE7E_100%)] [clip-path:polygon(9rem_0,100%_0,100%_100%,0_100%)] md:block" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 md:grid-cols-2 md:py-16">
          <div>
            <h1 className="text-4xl font-extrabold text-[#F2C230] md:text-5xl">{page?.title || d.admissions}</h1>
            <p lang={other} className="font-playfair mt-3 text-2xl font-bold text-white md:text-3xl">{c.titleEn as string}</p>
            <p className="mt-5 max-w-md text-base font-medium leading-relaxed text-white/85 md:text-lg">{c.sub as string}</p>
            <div aria-hidden className="mt-6 h-1 w-20 rounded bg-[#C8961E]" />
          </div>
          {photo && (
            <div className="relative rounded-xl shadow-2xl ring-1 ring-black/10 before:pointer-events-none before:absolute before:-inset-2.5 before:rounded-[0.9rem] before:border before:border-[#111111]/40 before:content-['']">
              <div className="relative aspect-video overflow-hidden rounded-xl bg-line">
                <Image src={photo.src} alt={d.schoolName} fill loading="eager" fetchPriority="high" unoptimized={photo.remote} sizes="(min-width: 768px) 560px, 100vw" className="object-cover" />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Process */}
      <section className="mx-auto max-w-7xl px-4 py-14">
        <h2 className="text-3xl font-extrabold text-[#111111]">{c.stepsTitle as string} <span lang={other} className="text-xl font-semibold text-[#6B4E0E]">{c.stepsEn as string}</span></h2>
        <ol className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {(c.steps as { icon: typeof Wallet; bn: string; en: string; text: string }[]).map(({ icon: Icon, bn, en, text }, i) => (
            <li key={bn} className={`${card} relative`}>
              <span aria-hidden className="absolute right-5 top-4 text-3xl font-extrabold text-[#C8961E]/40">{i + 1}</span>
              <Icon aria-hidden strokeWidth={1.5} className="h-9 w-9 text-[#C8961E]" />
              <h3 className="mt-4 text-xl font-extrabold">{bn}</h3>
              <p lang={other} className="text-sm font-semibold text-[#6B4E0E]">{en}</p>
              <p className="mt-2 text-base leading-7 text-[#2B2A25]">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Rules, eligibility and classes */}
      <section className="mx-auto grid max-w-7xl gap-6 px-4 pb-14 md:grid-cols-3">
        <div className={`${card} md:col-span-2`}>
          <h2 className="text-2xl font-extrabold text-[#111111]">{c.detailsTitle as string} <span lang={other} className="text-base font-semibold text-[#6B4E0E]">{c.detailsEn as string}</span></h2>
          <div className="mt-4 whitespace-pre-line text-[17px] leading-8 text-[#2B2A25]">{[page?.body, realCycle?.rules].filter(Boolean).join("\n\n") || DEMO.rules[lang]}</div>
        </div>
        <div className={card}>
          <h2 className="text-2xl font-extrabold text-[#111111]">{c.classesTitle as string}</h2>
          <p lang={other} className="text-sm font-semibold text-[#6B4E0E]">{c.classesEn as string}</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {(structure.classes.length > 0 ? structure.classes.map(className) : DEMO.classes[lang]).map((n) => (
              <li key={n} className="rounded-full border border-[#D9B25A] bg-white px-3 py-1 text-sm font-semibold text-[#111111]">{n}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* Key dates bar */}
      <section className="bg-[#111111] py-12">
        <div className="mx-auto max-w-7xl px-4">
          <h2 className="text-2xl font-extrabold text-[#F2C230] md:text-3xl">{cycle ? `${c.keyTitle as string}: ${cycle.name}` : (c.keyTitle as string)}</h2>
          {key.length > 0 ? (
            <ul className="mt-8 grid gap-8 sm:grid-cols-3">
              {key.map(({ icon: Icon, label, value }) => (
                <li key={label}>
                  <Icon aria-hidden strokeWidth={1.4} className="mb-3 h-8 w-8 text-[#C8961E]" />
                  <p className="text-sm text-white/65">{label}</p>
                  <p className="mt-0.5 text-xl font-bold text-white">{value}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 text-lg text-white/80">{c.closed as string}</p>
          )}
        </div>
      </section>

      {/* Online application & status check */}
      <section className="mx-auto max-w-7xl px-4 pt-12">
        <AdmissionInteractive
          cycleId={realCycle ? (realCycle as unknown as { id: string }).id : null}
          cycleName={realCycle?.name}
          classes={structure.classes.map((cl) => ({ id: cl.id, name: className(cl) }))}
        />
      </section>

      {/* Call to action */}
      <section className="mx-auto max-w-7xl px-4 py-14">
        <div className="rounded-2xl border-2 border-[#C8961E] bg-white p-8 text-center shadow-sm md:p-10">
          <h2 className="text-3xl font-extrabold text-[#111111]">{c.ctaTitle as string}</h2>
          <p lang={other} className="mt-1 text-lg font-semibold text-[#6B4E0E]">{c.ctaEn as string}</p>
          <p className="mx-auto mt-4 max-w-xl text-[17px] leading-8 text-[#2B2A25]">{c.ctaText as string}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {(cfg.phones.length > 0 ? cfg.phones : SCHOOL.phones).map((p) => (
              <a key={p} href={`tel:${p}`} className="inline-flex h-12 items-center gap-2 rounded-lg bg-[#111111] px-6 text-base font-bold text-[#F2C230] shadow-sm transition-colors hover:bg-[#2B2A25]">
                <Phone aria-hidden className="h-4 w-4" />
                {digits(p, lang)}
              </a>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export default function AdmissionsPage() {
  return (
    <PublicPage bare>
      <Suspense>
        <Body />
      </Suspense>
    </PublicPage>
  );
}
