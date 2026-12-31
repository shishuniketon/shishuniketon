import Link from "next/link";
import { setLang } from "@/app/lang-action";
import { getLang, t } from "@/lib/i18n";
import { getSiteSettings } from "@/lib/site/settings";
import { getSystemConfig } from "@/lib/site/school-config";
import { MobileMenu } from "./mobile-menu";
import { NavLinks, type NavItem } from "./nav-links";

export const digits = (v: string | number, lang: string) => (lang === "bn" ? String(v).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]) : String(v));

export function Crest({ src, name }: { src?: string; name: string }) {
  if (src) {
    return (
      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#D9B25A]/80 bg-white p-1 shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" width={40} height={40} className="max-h-full max-w-full object-contain" />
      </span>
    );
  }
  // Placeholder crest until the school supplies its logo.
  return (
    <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-accent bg-[#111111] font-serif text-xl font-bold text-[#F2C230]">
      {name.slice(0, 1)}
    </span>
  );
}

export async function Navbar() {
  const [lang, settings, cfg] = await Promise.all([getLang(), getSiteSettings(), getSystemConfig()]);
  const d = t(lang);
  const schoolName = lang === "bn" ? cfg.schoolNameBn : cfg.schoolNameEn;
  const items: NavItem[] = [
    { href: "/", label: d.home },
    { href: "/about", label: d.about },
    { href: "/academics", label: d.academics },
    { href: "/admissions", label: d.admissions },
    { href: "/results", label: d.results },
    { href: "/notices", label: d.notice },
  ];

  const switcher = (
    <form action={setLang} aria-label="Language" className="inline-flex shrink-0 overflow-hidden rounded-full border border-line bg-paper text-xs font-semibold">
      <button name="lang" value="en" aria-pressed={lang === "en"} className={`px-3 py-1.5 ${lang === "en" ? "bg-brand text-[#111111]" : "text-ink hover:bg-white"}`}>EN</button>
      <button name="lang" value="bn" aria-pressed={lang === "bn"} className={`px-3 py-1.5 ${lang === "bn" ? "bg-brand text-[#111111]" : "text-ink hover:bg-white"}`}>বাং</button>
    </form>
  );
  const login = (
    <Link href="/login" className="inline-flex h-10 items-center justify-center rounded-md bg-[#EBD7A7] px-5 text-sm font-semibold text-ink ring-1 ring-accent/60 transition-all duration-200 hover:scale-105 hover:bg-[#DFC484] hover:shadow-md">
      {d.login}
    </Link>
  );
  const apply = (
    <Link href="/admissions" className="inline-flex h-10 items-center justify-center rounded-md bg-[#111111] px-5 text-sm font-bold text-[#F2C230] transition-all duration-200 hover:scale-105 hover:bg-[#2A2A2A] hover:shadow-md">
      {d.applyNow}
    </Link>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-[#FBF5E4]/95 shadow-sm backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5">
        <Link href="/" className="flex items-center gap-3">
          <Crest src={settings.logo} name={schoolName} />
          <span className="leading-tight">
            <span className="block font-serif text-[17px] font-bold text-[#8A6410]">{schoolName}</span>
            <span className="block text-xs text-muted">EIIN: {digits(cfg.eiin, lang)}</span>
          </span>
        </Link>

        <div className="hidden items-center gap-4 xl:gap-6 lg:flex">
          {switcher}
          <nav aria-label="Main">
            <NavLinks items={items} />
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            {login}
            {apply}
          </div>
        </div>

        <MobileMenu items={items} openLabel={d.menu} closeLabel={d.close}>
          <div className="justify-self-start">{switcher}</div>
          {login}
          {apply}
        </MobileMenu>
      </div>
    </header>
  );
}
