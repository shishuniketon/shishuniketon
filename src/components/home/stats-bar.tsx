import type { Dict, Lang } from "@/lib/i18n";
import type { HomeData } from "@/lib/site/home";
import { DEFAULT_SYSTEM_CONFIG, type SystemConfig } from "@/lib/site/school-config";
import { digits } from "./navbar";

interface Stat {
  n: string;
  label: string;
}

/**
 * Full-width dark gold-accented stats strip using real DB / Super Admin values with verified fallbacks.
 */
export function StatsBar({ data, dict, lang, cfg = DEFAULT_SYSTEM_CONFIG }: { data: Pick<HomeData, "stats" | "settings">; dict: Dict; lang: Lang; cfg?: SystemConfig }) {
  const { stats, settings: s } = data;
  const live = [
    (s.statStudents || stats.students > 0) && { n: s.statStudents || digits(stats.students, lang), label: dict.statStudents },
    (s.statFaculty || stats.teachers > 0) && { n: s.statFaculty || digits(stats.teachers, lang), label: dict.statFaculty },
    (s.statPass || stats.passRate != null) && { n: s.statPass || `${digits(stats.passRate ?? 0, lang)}%`, label: dict.statPass },
  ].filter(Boolean) as Stat[];

  const classes: Stat = { n: dict.classesValue, label: dict.statClasses };
  const address = lang === "bn" ? cfg.addressBn : cfg.addressEn;
  const facts: Stat[] = [
    { n: digits(cfg.eiin, lang), label: dict.factEiin },
    { n: address, label: dict.factLocationLabel },
    { n: dict.factDigital, label: dict.factDigitalLabel },
  ];
  const items = live.length > 0 ? [...live, classes] : [facts[0], classes, facts[1], facts[2]];

  return (
    <section aria-label={dict.glance} className="bg-[#111111]">
      <dl className="mx-auto flex max-w-7xl flex-wrap items-stretch justify-center px-4 py-10 md:py-12">
        {items.map((i, idx) => (
          <div
            key={i.label + i.n}
            className={`flex min-h-24 w-1/2 flex-col items-center justify-center px-4 py-3 text-center md:w-auto md:min-w-48 md:px-10 ${idx % 2 === 1 ? "max-md:border-l max-md:border-white/15" : ""} ${idx > 0 ? "md:border-l md:border-white/15" : ""}`}
          >
            <dd className={`font-serif font-extrabold leading-tight text-[#F2C230] ${/^[\d০-৯,+%.]+$/.test(i.n) ? "text-3xl md:text-4xl lg:text-[42px]" : "text-xl md:text-[1.6rem]"}`}>{i.n}</dd>
            <dt className="mt-1.5 text-sm font-medium text-white/85 md:text-base">{i.label}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}
