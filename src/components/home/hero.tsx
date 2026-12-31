import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { ArrowUpRight, FileText } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Reveal } from "@/components/motion";
import type { Dict, Lang } from "@/lib/i18n";
import type { HomeSettings } from "@/lib/site/home";
import { DEFAULT_SYSTEM_CONFIG, type SystemConfig } from "@/lib/site/school-config";
import { digits } from "./navbar";

/** Default hero photograph: the school building. Drop the file here and it is used automatically. */
const LOCAL_HERO = "/images/school-hero.jpg";
const HERO_ALT = "তারাগঞ্জ শিশু নিকেতন — মূল ভবন, তারাগঞ্জ, রংপুর";

/** The photo's URL, versioned by its modified time. Replacing the file changes the URL, so browsers fetch the new one. */
export function localHeroSrc(): string | null {
  const file = path.join(process.cwd(), "public", LOCAL_HERO);
  if (!existsSync(file)) return null;
  return `${LOCAL_HERO}?v=${Math.floor(statSync(file).mtimeMs)}`;
}

export function Hero({ s, dict, lang, cfg = DEFAULT_SYSTEM_CONFIG }: { s: HomeSettings; dict: Dict; lang: Lang; cfg?: SystemConfig }) {
  // A hero image set in the CMS wins; otherwise the school building photo; otherwise the facts card.
  const local = localHeroSrc();
  const photo = s.heroImage ? { src: s.heroImage, remote: true } : local ? { src: local, remote: false } : null;
  const primaryTitle = lang === "en" ? dict.heroEn : (s.heroTitle || dict.heroBn);
  const secondaryTitle = lang === "en" ? (s.heroTitle || dict.heroBn) : dict.heroEn;
  const address = lang === "bn" ? cfg.addressBn : cfg.addressEn;

  return (
    <section className="relative overflow-x-clip bg-[linear-gradient(120deg,#FAF2DD_0%,#F6EBCB_100%)]">
      <span aria-hidden className="absolute inset-y-0 left-0 z-10 w-1 bg-accent" />
      <div className="mx-auto grid max-w-7xl gap-10 px-4 pb-16 pt-10 md:grid-cols-[55fr_45fr] md:items-center md:gap-14 md:pt-16">
        <Reveal>
          <p className="mb-3 inline-flex flex-wrap items-center gap-2 rounded-full border border-[#D9B25A] bg-white/80 px-3.5 py-1 text-xs font-bold text-[#6B4E0E] shadow-xs">
            <span>EIIN: {digits(cfg.eiin, lang)}</span>
            <span aria-hidden>•</span>
            <span>{address}</span>
            <span aria-hidden>•</span>
            <span>{dict.classesValue}</span>
          </p>
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-[#111815] md:text-5xl lg:text-[52px]">{primaryTitle}</h1>
          <p lang={lang === "bn" ? "en" : "bn"} className="font-playfair mt-3 text-2xl font-bold leading-snug text-[#1B2420] md:text-3xl lg:text-[38px]">
            {secondaryTitle}
          </p>
          <p className="mt-5 max-w-[50ch] text-base leading-relaxed text-[#424D47] md:text-lg">{s.heroSubtitle || dict.heroText}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/admissions" className="inline-flex min-h-12 items-center gap-2 rounded-md bg-[#111111] px-6 text-[15px] font-bold text-[#F2C230] shadow-md transition-colors hover:bg-[#2A2A2A]">
              {dict.applyOnline}
              {dict.applyOnlineSub && <span lang="en" className="font-normal opacity-90">{dict.applyOnlineSub}</span>}
              <ArrowUpRight size={18} strokeWidth={1.8} aria-hidden />
            </Link>
            <Link href="/results" className="inline-flex min-h-12 items-center gap-2 rounded-md border-2 border-[#C8961E] bg-white/75 px-6 text-[15px] font-bold text-[#6B4E0E] transition-colors hover:bg-[#C8961E] hover:text-[#111111]">
              <FileText size={18} strokeWidth={1.7} aria-hidden />
              {dict.resultPortal}
              {dict.resultPortalSub && <span lang="en" className="font-normal opacity-90">{dict.resultPortalSub}</span>}
            </Link>
          </div>
        </Reveal>

        <div className="hero-frame -mx-4 self-stretch bg-[linear-gradient(135deg,#F2DA94_0%,#E3BC5C_55%,#EDCE7E_100%)] px-4 py-8 md:mx-0 md:flex md:items-center md:bg-none md:px-0 md:py-0">
          <Reveal delay={0.08} className="w-full">
            {photo ? (
              <div className="relative rounded-xl shadow-xl ring-1 ring-white/40 before:pointer-events-none before:absolute before:-inset-2.5 before:rounded-[0.9rem] before:border before:border-accent/80 before:content-['']">
                <div className="relative aspect-video overflow-hidden rounded-xl bg-line">
                  <Image
                    src={photo.src}
                    alt={`${lang === "bn" ? cfg.schoolNameBn : cfg.schoolNameEn} — ${HERO_ALT}`}
                    fill
                    loading="eager"
                    fetchPriority="high"
                    unoptimized={photo.remote}
                    sizes="(min-width: 1280px) 560px, (min-width: 768px) 45vw, 100vw"
                    className="object-cover object-center"
                  />
                </div>
              </div>
            ) : (
              <div className="relative rounded-xl bg-[#FDF9EC] p-1.5 shadow-[0_18px_40px_-12px_rgba(9,54,39,0.5)] before:pointer-events-none before:absolute before:-inset-2.5 before:rounded-[0.9rem] before:border before:border-accent/80 before:content-['']">
                <SchoolFacts dict={dict} lang={lang} cfg={cfg} />
              </div>
            )}
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/** Real school facts, shown until a campus photograph is available. */
function SchoolFacts({ dict, lang, cfg }: { dict: Dict; lang: Lang; cfg: SystemConfig }) {
  const rows: [string, string][] = [
    [dict.institution, lang === "bn" ? cfg.schoolNameBn : cfg.schoolNameEn],
    [dict.eiin, digits(cfg.eiin, lang)],
    [dict.classesLabel, dict.classesValue],
    [dict.address, lang === "bn" ? cfg.addressBn : cfg.addressEn],
    [dict.mobile, digits(cfg.phones[0] ?? "", lang)],
  ];
  return (
    <div className="overflow-hidden rounded-lg bg-paper-2">
      <p className="bg-[#111111] px-4 py-2.5 text-sm font-semibold text-white">{dict.profile}</p>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[6rem_1fr] gap-3 border-b border-line px-4 py-3.5 last:border-b-0">
            <dt className="text-sm text-muted">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
