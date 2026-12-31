import { Suspense } from "react";
import { digits } from "@/components/home/navbar";
import { PublicPage } from "@/components/public-page";
import { ResultBand } from "@/components/result-ui";
import { getLang } from "@/lib/i18n";
import { getSystemConfig } from "@/lib/site/school-config";
import { publishedEvents, publishedNotices } from "@/lib/supabase/public";
import { NoticesBoard } from "./notices-client";

export const metadata = { title: "নোটিশ বোর্ড · তারাগঞ্জ শিশু নিকেতন" };

async function List() {
  const [lang, notices, events, cfg] = await Promise.all([getLang(), publishedNotices(), publishedEvents(), getSystemConfig()]);
  const bn = lang === "bn";
  return (
    <>
      <ResultBand
        title={bn ? "নোটিশ বোর্ড" : "Notice Board"}
        en={bn ? "Notices, Circulars & Events" : "বিজ্ঞপ্তি, পরীক্ষার তারিখ ও অনুষ্ঠান"}
        sub={
          bn
            ? "বিদ্যালয়ের সকল দাপ্তরিক ঘোষণা, পরীক্ষার সময়সূচি, ছুটি ও ভর্তি সংক্রান্ত সর্বশেষ তথ্য।"
            : "Official announcements, exam circulars, holidays and admission notices from the school office."
        }
      />
      <section className="mx-auto max-w-7xl px-4 py-12">
        <NoticesBoard lang={lang} notices={notices} events={events} primaryPhone={cfg.phones[0] ? digits(cfg.phones[0], lang) : undefined} rawPhone={cfg.phones[0]} />
      </section>
    </>
  );
}

export default function NoticesPage() {
  return (
    <PublicPage bare>
      <Suspense fallback={<div className="min-h-screen bg-paper" />}>
        <List />
      </Suspense>
    </PublicPage>
  );
}
