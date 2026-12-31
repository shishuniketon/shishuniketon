import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { setLang } from "@/app/lang-action";
import type { Lang } from "@/lib/i18n";
import { SCHOOL } from "@/lib/school";

const BRAND = {
  bn: { name: "তারাগঞ্জ শিশু নিকেতন", eiin: "EIIN: ১৩১০২৮", place: "তারাগঞ্জ, রংপুর", back: "হোমপেজে ফিরে যান" },
  en: { name: "Taragonj Shishu Niketon", eiin: `EIIN: ${SCHOOL.eiin}`, place: "Taragonj, Rangpur", back: "Back to homepage" },
} satisfies Record<Lang, unknown>;

export interface ShellCopy {
  badge: string;
  headA: string;
  headB: string;
  sub: string;
  features: { icon: LucideIcon; text: string }[];
}

function Crest({ size = 48 }: { size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#D4A853] bg-white p-0.5"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="" className="h-full w-full object-contain" />
    </span>
  );
}

/** Split-screen frame shared by the login and password-recovery pages. `children` is the card body. */
export function AuthShell({ lang, copy, children }: { lang: Lang; copy: ShellCopy; children: React.ReactNode }) {
  const b = BRAND[lang];
  return (
    <div className="grid min-h-screen grid-cols-1 grid-rows-[auto_1fr] lg:grid-cols-2 lg:grid-rows-1">
      {/* Mobile header */}
      <header className="flex items-center gap-3 bg-[#141414] px-5 py-4 lg:hidden">
        <Crest />
        <div className="leading-tight">
          <p className="text-lg font-bold text-white">{b.name}</p>
          <p className="text-xs tracking-wider text-[#F2C230]/80">{b.eiin}</p>
          <span className="mt-1.5 inline-flex w-fit items-center rounded-full border border-[#D4A853]/60 px-3 py-0.5 text-[11px] font-medium tracking-wide text-[#F2C230]">{copy.badge}</span>
        </div>
      </header>

      {/* Left brand panel */}
      <aside className="hidden bg-[radial-gradient(ellipse_at_30%_20%,#2E2A1C_0%,#141414_45%,#050505_100%)] p-5 lg:flex">
        <div className="relative flex w-full flex-col justify-between overflow-hidden rounded-sm border border-[#D4A853]/35 p-10 shadow-[inset_0_0_80px_rgba(0,0,0,0.35),inset_0_2px_0_rgba(226,194,117,0.18)] xl:p-14">
          <span aria-hidden className="pointer-events-none absolute -right-28 top-1/4 h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(circle_at_35%_30%,#34301F_0%,#141414_55%,#050505_100%)] opacity-70 shadow-[0_40px_80px_rgba(0,0,0,0.45)]" />
          <span aria-hidden className="pointer-events-none absolute -left-24 bottom-10 h-72 w-72 rounded-full bg-[radial-gradient(circle_at_35%_30%,#2A2619_0%,#1A1A1A_60%,#0A0A0A_100%)] opacity-60 shadow-[0_30px_60px_rgba(0,0,0,0.4)]" />
          <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full opacity-30" preserveAspectRatio="none" viewBox="0 0 100 100">
            <line x1="62" y1="0" x2="100" y2="38" stroke="#D4A853" strokeWidth="0.15" />
            <line x1="72" y1="0" x2="100" y2="28" stroke="#D4A853" strokeWidth="0.1" />
            <line x1="100" y1="62" x2="72" y2="100" stroke="#D4A853" strokeWidth="0.15" />
            <line x1="100" y1="74" x2="84" y2="100" stroke="#D4A853" strokeWidth="0.1" />
          </svg>
          <span aria-hidden className="pointer-events-none absolute -bottom-24 -right-20 select-none font-serif text-[26rem] font-bold leading-none text-white opacity-[0.06]">ত</span>

          <div className="relative flex items-center gap-3">
            <Crest />
            <div className="leading-tight">
              <p className="text-2xl font-extrabold text-white">{b.name}</p>
              <p className="text-sm font-semibold tracking-wider text-[#F2C230]">{b.eiin}</p>
            </div>
          </div>

          <div className="relative">
            <span className="mb-5 inline-flex w-fit items-center rounded-full border border-[#D4A853]/60 px-4 py-1.5 text-sm font-bold tracking-wide text-[#F2C230]">{copy.badge}</span>
            <h1 className="text-4xl font-extrabold leading-tight drop-shadow-[0_4px_8px_rgba(0,0,0,0.35)] xl:text-5xl">
              <span className="text-white">{copy.headA}</span>
              <span className="text-[#F2C230]">{copy.headB}</span>
            </h1>
            <p className="mt-3 text-lg font-semibold text-white/80">{copy.sub}</p>
            <div className="my-7 h-px w-24 bg-[#D4A853]/60" />
            <ul className="grid grid-cols-3 gap-4 [perspective:1000px]">
              {copy.features.map(({ icon: Icon, text }) => (
                <li key={text} className="min-h-44 rounded-2xl border border-[#D4A853]/50 bg-gradient-to-b from-[#2B2717] to-[#0E0E0E] p-6 shadow-[0_22px_32px_-12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(226,194,117,0.3)] transition-all duration-300 hover:-translate-y-1.5 hover:border-[#D4A853] hover:shadow-[0_30px_40px_-12px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(226,194,117,0.4)]">
                  <Icon aria-hidden strokeWidth={1.3} className="mb-4 h-9 w-9 text-[#F2C230]" />
                  <p className="text-sm font-bold leading-snug text-white xl:text-base">{text}</p>
                </li>
              ))}
            </ul>
          </div>

          <span aria-hidden className="absolute bottom-0 left-0 h-5 w-5 border-r border-t border-[#D4A853]/35" />
          <p className="relative text-sm font-semibold text-white/60">{b.place}</p>
        </div>
      </aside>

      {/* Right panel */}
      <main className="relative flex flex-col items-center justify-center bg-[#F7EFD9] px-4 py-16 sm:px-10 lg:py-10">
        <span aria-hidden className="pointer-events-none absolute inset-3 hidden border border-[#D4A853]/20 lg:block" />
        <div className="absolute right-4 top-4 flex items-center gap-4 sm:right-8 sm:top-6">
          <Link href="/" className="text-base font-bold text-[#1E2622] transition-colors hover:text-[#141414]">← {b.back}</Link>
          <form action={setLang} aria-label="Language" className="inline-flex rounded-md bg-[#EAE6DC] p-0.5 text-xs font-semibold text-[#1E2622]">
            <button name="lang" value="en" aria-pressed={lang === "en"} className={`rounded px-2.5 py-1 ${lang === "en" ? "bg-[#FDF9EC] shadow-sm" : ""}`}>EN</button>
            <button name="lang" value="bn" aria-pressed={lang === "bn"} className={`rounded px-2.5 py-1 ${lang === "bn" ? "bg-[#FDF9EC] shadow-sm" : ""}`}>বাং</button>
          </form>
        </div>

        <div className="relative mt-8 w-full max-w-[480px] overflow-hidden rounded-2xl border border-[#E8E4DA] bg-[#FDF9EC] shadow-[0_14px_44px_rgba(200,150,30,0.08)] lg:mt-0">
          <div aria-hidden className="h-[3px] w-full bg-gradient-to-r from-[#C89F4C] via-[#F2C230] to-[#C89F4C]" />
          <div className="p-8 sm:p-10">{children}</div>
        </div>
      </main>
    </div>
  );
}
