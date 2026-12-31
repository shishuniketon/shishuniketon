import { getLang } from "@/lib/i18n";

/** Sets the language and the matching font pair (Bangla: Noto Serif Bengali + Hind Siliguri, English: Playfair + Inter). */
export async function LangShell({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <div data-lang={lang} lang={lang} className="site-root bg-paper text-ink">
      {children}
    </div>
  );
}
