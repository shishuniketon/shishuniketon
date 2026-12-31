import { Award, BookOpenCheck, Building2, Eye, GraduationCap, Laptop, MapPin, Phone, School, ShieldCheck, Target, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { localHeroSrc } from "@/components/home/hero";
import { digits } from "@/components/home/navbar";
import { PublicPage } from "@/components/public-page";
import { getLang, t, type Lang } from "@/lib/i18n";
import { getHomeData } from "@/lib/site/home";
import { getPageBody } from "@/lib/site/pages";
import { getSystemConfig } from "@/lib/site/school-config";

export const metadata = { title: "আমাদের সম্পর্কে · তারাগঞ্জ শিশু নিকেতন" };

const COPY = {
  bn: {
    subEn: "About Our Institution",
    historyTitle: "আমাদের ইতিহাস ও পরিচিতি",
    historyEn: "History & Institutional Overview",
    more: "একাডেমিক তথ্য ও রুটিন",
    resultsLink: "ডিজিটাল ফলাফল",
    missionTitle: "আমাদের লক্ষ্য",
    visionTitle: "আমাদের উদ্দেশ্য",
    strip: "একটি আদর্শ বিদ্যাপীঠ",
    leadership: "নেতৃত্ব ও শিক্ষকমণ্ডলী",
    leadershipEn: "Leadership & Faculty",
    tagline: "তারাগঞ্জ উপজেলার একটি ঐতিহ্যবাহী শিক্ষাপ্রতিষ্ঠান, জ্ঞানচর্চার ধারাবাহিকতায় আধুনিক শিক্ষার পথে।",
    features: [
      { icon: Users, primary: "অভিজ্ঞ শিক্ষকমণ্ডলী", secondary: "Experienced Educators" },
      { icon: Laptop, primary: "ডিজিটাল শিক্ষা ও ফলাফল", secondary: "Digital Learning & Results" },
      { icon: ShieldCheck, primary: "নৈতিকতা ও শৃঙ্খলা", secondary: "Moral Values & Discipline" },
      { icon: School, primary: "নিরাপদ ও স্নেহময় পরিবেশ", secondary: "Safe & Caring Campus" },
    ],
    factHeader: "এক নজরে প্রতিষ্ঠান",
    classesLabel: "পাঠদান স্তর",
    classesVal: "প্লে থেকে দশম শ্রেণি (SSC)",
    groupsLabel: "বিভাগ (নবম–দশম)",
    groupsVal: "বিজ্ঞান, মানবিক ও ব্যবসায় শিক্ষা",
    demoRoles: [
      {
        key: "r1",
        icon: Award,
        title: "পরিচালনা পর্ষদ ও সভাপতি",
        sub: "বিদ্যালয়ের নীতি-নির্ধারণ, অবকাঠামোগত উন্নয়ন ও সার্বিক তদারকি।",
      },
      {
        key: "r2",
        icon: GraduationCap,
        title: "প্রধান শিক্ষক ও প্রশাসন",
        sub: "দৈনন্দিন একাডেমিক কার্যক্রম, পরীক্ষার মান ও শৃঙ্খলা পরিচালনা।",
      },
      {
        key: "r3",
        icon: BookOpenCheck,
        title: "সহকারী ও শ্রেণি শিক্ষকবৃন্দ",
        sub: "বিষয়ভিত্তিক পাঠদান, মূল্যায়ন ও শিক্ষার্থীদের নিবিড় যত্ন।",
      },
    ],
  },
  en: {
    subEn: "আমাদের সম্পর্কে",
    historyTitle: "Our History & Overview",
    historyEn: "আমাদের ইতিহাস ও পরিচিতি",
    more: "Academics & Routines",
    resultsLink: "Digital Results",
    missionTitle: "Our Mission",
    visionTitle: "Our Vision",
    strip: "A Model Educational Institution",
    leadership: "Leadership & Faculty",
    leadershipEn: "নেতৃত্ব ও শিক্ষকমণ্ডলী",
    tagline: "A trusted institution in Taragonj, Rangpur, blending strong moral foundations with modern education.",
    features: [
      { icon: Users, primary: "Experienced Educators", secondary: "Dedicated subject teachers" },
      { icon: Laptop, primary: "Digital Results & Portal", secondary: "Transparent academic records" },
      { icon: ShieldCheck, primary: "Values & Discipline", secondary: "Character-first schooling" },
      { icon: School, primary: "Safe Campus", secondary: "Child-friendly classrooms" },
    ],
    factHeader: "Institution Profile",
    classesLabel: "Grade Levels",
    classesVal: "Play to Class 10 (SSC)",
    groupsLabel: "Secondary Groups",
    groupsVal: "Science, Humanities & Business Studies",
    demoRoles: [
      {
        key: "r1",
        icon: Award,
        title: "Governing Body",
        sub: "Institutional governance, development and community oversight.",
      },
      {
        key: "r2",
        icon: GraduationCap,
        title: "Head Teacher & Administration",
        sub: "Academic standards, examinations and daily school leadership.",
      },
      {
        key: "r3",
        icon: BookOpenCheck,
        title: "Faculty & Class Teachers",
        sub: "Subject instruction, continuous assessment and student mentoring.",
      },
    ],
  },
} satisfies Record<Lang, Record<string, unknown>>;

const DEMO_TEXT = {
  history: {
    bn: "তারাগঞ্জ উপজেলার একটি ঐতিহ্যবাহী শিক্ষাপ্রতিষ্ঠান হিসেবে তারাগঞ্জ শিশু নিকেতন দীর্ঘদিন ধরে এলাকার শিশুদের শিক্ষার আলো দিয়ে আসছে। শুরুর দিনের সীমিত আয়োজন থেকে আজ এটি আধুনিক শ্রেণিকক্ষ ও ডিজিটাল শিক্ষার সুবিধাসহ একটি পূর্ণাঙ্গ বিদ্যাপীঠ।\n\nএখানে প্লে ও নার্সারি থেকে দশম শ্রেণি (SSC) পর্যন্ত প্রতিটি শিক্ষার্থীর মেধা, নৈতিকতা ও সৃজনশীলতার বিকাশে অভিজ্ঞ শিক্ষকমণ্ডলী নিয়মিত পাঠদান করে আসছেন।",
    en: "Taragonj Shishu Niketon has long brought the light of learning to children across Taragonj Upazila, Rangpur. From modest beginnings, it has grown into a complete school with modern classrooms and digital academic management.\n\nFrom Play and Nursery through Class 10 (SSC), dedicated teachers guide students with equal care for academics, discipline and character.",
  },
  mission: {
    bn: "শিক্ষার্থীদের সুপ্ত প্রতিভার বিকাশ ঘটানো এবং মানসম্মত শিক্ষার মাধ্যমে তাদের দক্ষ, সৎ ও দায়িত্বশীল নাগরিক হিসেবে গড়ে তোলা।",
    en: "To nurture every student's potential and, through quality education, shape capable, honest and responsible citizens.",
  },
  vision: {
    bn: "নৈতিকতা ও আধুনিক প্রযুক্তির সমন্বয়ে একটি আদর্শ শিক্ষাপ্রতিষ্ঠান হিসেবে গড়ে ওঠা, যেখানে প্রতিটি শিশু আত্মবিশ্বাসী হয়ে বেড়ে উঠবে।",
    en: "To be a model school uniting moral values with modern technology so every child grows with confidence.",
  },
};

const card = "rounded-2xl border border-[#D9B25A] bg-[linear-gradient(160deg,#FDF9EC_0%,#F6E9C3_100%)] p-7 shadow-sm";

function splitBody(body?: string) {
  if (!body?.trim()) return { history: "", mission: "", vision: "" };
  const parts = body.split(/^\s*-{3,}\s*$/m).map((p) => p.trim());
  return { history: parts[0] ?? "", mission: parts[1] ?? "", vision: parts[2] ?? "" };
}

async function Body() {
  const [lang, page, data, cfg] = await Promise.all([getLang(), getPageBody("about"), getHomeData(), getSystemConfig()]);
  const d = t(lang);
  const c = COPY[lang];
  const s = data.settings;
  const schoolName = lang === "bn" ? cfg.schoolNameBn : cfg.schoolNameEn;
  const address = lang === "bn" ? cfg.addressBn : cfg.addressEn;
  const primaryPhone = cfg.phones[0] ?? "";
  const split = splitBody(page?.body);
  const history = split.history || DEMO_TEXT.history[lang];
  const mission = split.mission || DEMO_TEXT.mission[lang];
  const vision = split.vision || DEMO_TEXT.vision[lang];
  const local = localHeroSrc();
  const bannerPhoto = s.heroImage ? { src: s.heroImage, remote: true } : local ? { src: local, remote: false } : null;
  const secondaryPhoto = data.gallery[0]?.file_path && data.gallery[0].file_path !== bannerPhoto?.src ? data.gallery[0] : null;

  const real: { key: string; name: string; role: string; photo?: string | null }[] = [];
  try {
    const { supabasePublic } = await import("@/lib/supabase/public");
    const { data: comm } = await supabasePublic().from("site_settings").select("value").eq("key", "committee").maybeSingle();
    const members = (comm?.value as { members?: { name: string; role: string }[] } | undefined)?.members ?? [];
    members.forEach((m, i) => {
      if (m?.name?.trim()) real.push({ key: `c${i}`, name: m.name, role: m.role });
    });
  } catch {
    // ignore when site_settings is not yet created
  }
  if (s.headName?.trim()) real.push({ key: "head", name: s.headName, role: s.headTitle || d.headDefault, photo: s.headPhoto });
  if (s.showFaculty !== false) for (const f of data.faculty.slice(0, 8)) real.push({ key: f.id, name: f.name, role: f.designation ?? f.qualification ?? "", photo: f.photo });

  return (
    <>
      {/* Banner */}
      <section className="relative overflow-hidden bg-[#111111]">
        <span aria-hidden className="absolute inset-y-0 right-0 hidden w-[48%] bg-[linear-gradient(135deg,#F2DA94_0%,#E3BC5C_55%,#EDCE7E_100%)] [clip-path:polygon(9rem_0,100%_0,100%_100%,0_100%)] md:block" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 md:grid-cols-2 md:py-16">
          <div>
            <h1 className="text-4xl font-extrabold text-[#F2C230] md:text-5xl">{page?.title || d.about}</h1>
            <p lang={lang === "bn" ? "en" : "bn"} className="font-playfair mt-3 text-2xl font-bold text-white md:text-3xl">
              {lang === "bn" ? `${c.subEn} · ${cfg.schoolNameEn}` : `${cfg.schoolNameBn} · ${c.subEn}`}
            </p>
            <p className="mt-4 max-w-md text-base font-medium leading-relaxed text-white/85 md:text-lg">
              {c.classesVal} · {address} · EIIN: {digits(cfg.eiin, lang)}
            </p>
            <div aria-hidden className="mt-6 h-1 w-20 rounded bg-[#C8961E]" />
            <p className="mt-6 max-w-lg border-t border-[#C8961E]/40 pt-5 text-base leading-7 text-[#E3BC5C]">{c.tagline}</p>
          </div>
          {bannerPhoto && (
            <div className="relative rounded-xl shadow-2xl ring-1 ring-black/10 before:pointer-events-none before:absolute before:-inset-2.5 before:rounded-[0.9rem] before:border before:border-[#111111]/40 before:content-['']">
              <div className="relative aspect-video overflow-hidden rounded-xl bg-line">
                <Image
                  src={bannerPhoto.src}
                  alt={schoolName}
                  fill
                  loading="eager"
                  fetchPriority="high"
                  unoptimized={bannerPhoto.remote}
                  sizes="(min-width: 768px) 560px, 100vw"
                  className="object-cover"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* History & School Profile Card (never duplicates banner image) */}
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 md:grid-cols-2">
        {secondaryPhoto ? (
          <figure className="overflow-hidden rounded-2xl border border-[#D9B25A] bg-white shadow-md">
            <div className="relative aspect-[4/3]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={secondaryPhoto.file_path} alt={secondaryPhoto.caption ?? schoolName} className="h-full w-full object-cover" />
            </div>
            {(secondaryPhoto.caption || secondaryPhoto.album) && (
              <figcaption className="border-t border-[#E8D49A] bg-[#FDF9EC] px-4 py-2.5 text-sm font-medium text-[#4A4535]">
                {secondaryPhoto.caption || secondaryPhoto.album}
              </figcaption>
            )}
          </figure>
        ) : (
          <div className="overflow-hidden rounded-2xl border-2 border-[#C8961E] bg-white shadow-md">
            <div className="flex items-center gap-3 bg-[#111111] px-6 py-4 text-[#F2C230]">
              <Building2 size={22} aria-hidden />
              <div>
                <p className="text-base font-extrabold">{c.factHeader}</p>
                <p className="text-xs text-white/75">{schoolName}</p>
              </div>
            </div>
            <dl className="divide-y divide-[#EFEAD9] px-6 py-2 text-sm sm:text-base">
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#525C57]">EIIN</dt>
                <dd className="font-extrabold text-[#111111]">{digits(cfg.eiin, lang)}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#525C57]">{c.classesLabel}</dt>
                <dd className="font-bold text-[#111111]">{c.classesVal}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="text-[#525C57]">{c.groupsLabel}</dt>
                <dd className="text-right font-bold text-[#111111]">{c.groupsVal}</dd>
              </div>
              <div className="flex justify-between gap-4 py-3">
                <dt className="flex items-center gap-1.5 text-[#525C57]"><MapPin size={15} className="text-[#8A6410]" aria-hidden />{d.address}</dt>
                <dd className="text-right font-semibold text-[#111111]">{address}</dd>
              </div>
              {primaryPhone && (
                <div className="flex justify-between gap-4 py-3">
                  <dt className="flex items-center gap-1.5 text-[#525C57]"><Phone size={15} className="text-[#8A6410]" aria-hidden />{d.mobile}</dt>
                  <dd className="font-bold text-[#6B4E0E]"><a href={`tel:${primaryPhone}`} className="hover:underline">{digits(primaryPhone, lang)}</a></dd>
                </div>
              )}
            </dl>
          </div>
        )}

        <div>
          <h2 className="text-3xl font-extrabold text-[#111111]">{c.historyTitle}</h2>
          <p lang={lang === "bn" ? "en" : "bn"} className="mt-1 text-lg font-semibold text-[#6B4E0E]">{c.historyEn}</p>
          <div className="mt-5 whitespace-pre-line text-[17px] leading-8 text-[#2B2A25]">{history}</div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/academics" className="inline-flex h-11 items-center rounded-lg bg-[#111111] px-6 text-sm font-bold text-[#F2C230] shadow-sm transition-colors hover:bg-[#2A2A2A]">
              {c.more} →
            </Link>
            <Link href="/results" className="inline-flex h-11 items-center rounded-lg border-2 border-[#C8961E] bg-[#FDF9EC] px-5 text-sm font-bold text-[#6B4E0E] transition-colors hover:bg-[#F6E9C3]">
              {c.resultsLink}
            </Link>
          </div>
        </div>
      </section>

      {/* Mission & Vision */}
      <section className="mx-auto grid max-w-7xl gap-6 px-4 pb-14 md:grid-cols-2">
        <div className={card}>
          <Target aria-hidden strokeWidth={1.5} className="h-9 w-9 text-[#8A6410]" />
          <h3 className="mt-4 text-2xl font-extrabold text-[#111111]">{c.missionTitle}</h3>
          <p className="mt-3 whitespace-pre-line text-[17px] leading-8 text-[#2B2A25]">{mission}</p>
        </div>
        <div className={card}>
          <Eye aria-hidden strokeWidth={1.5} className="h-9 w-9 text-[#8A6410]" />
          <h3 className="mt-4 text-2xl font-extrabold text-[#111111]">{c.visionTitle}</h3>
          <p className="mt-3 whitespace-pre-line text-[17px] leading-8 text-[#2B2A25]">{vision}</p>
        </div>
      </section>

      {/* Feature strip */}
      <section className="bg-[#111111] py-12">
        <div className="mx-auto max-w-7xl px-4">
          <h2 className="text-2xl font-extrabold text-[#F2C230] md:text-3xl">{c.strip}</h2>
          <ul className="mt-8 grid grid-cols-2 gap-8 md:grid-cols-4">
            {c.features.map(({ icon: Icon, primary, secondary }) => (
              <li key={primary} className="md:border-l md:border-white/15 md:pl-6 md:first:border-l-0 md:first:pl-0">
                <Icon aria-hidden strokeWidth={1.5} className="mb-3 h-8 w-8 text-[#C8961E]" />
                <p className="text-base font-bold text-white">{primary}</p>
                <p className="mt-0.5 text-sm text-white/65">{secondary}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Leadership & Faculty */}
      <section id="leadership" className="mx-auto max-w-7xl px-4 py-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-3xl font-extrabold text-[#111111]">{c.leadership}</h2>
            <p lang={lang === "bn" ? "en" : "bn"} className="mt-1 text-lg font-semibold text-[#6B4E0E]">{c.leadershipEn}</p>
          </div>
          <Link href="/admissions" className="text-sm font-bold text-[#8A6410] underline underline-offset-2 hover:text-[#111111]">
            {d.admissions} →
          </Link>
        </div>

        {real.length > 0 ? (
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {real.map((p) => (
              <li key={p.key} className="flex items-center gap-4 rounded-2xl border border-[#D9B25A] bg-[#FDF9EC] p-5 shadow-sm">
                {p.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.photo} alt={p.name} className="h-20 w-20 shrink-0 rounded-xl object-cover ring-1 ring-[#D9B25A]" />
                ) : (
                  <span aria-hidden className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-[#111111] font-serif text-2xl font-bold text-[#F2C230]">
                    {p.name.slice(0, 1)}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-lg font-extrabold text-[#111111]">{p.name}</p>
                  {p.role && <p className="mt-0.5 text-sm font-semibold text-[#6B4E0E]">{p.role}</p>}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {c.demoRoles.map(({ key, icon: Icon, title, sub }) => (
              <article key={key} className={card}>
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#111111] text-[#F2C230]">
                  <Icon size={24} strokeWidth={1.6} aria-hidden />
                </span>
                <h3 className="mt-4 text-xl font-extrabold text-[#111111]">{title}</h3>
                <p className="mt-2 text-sm leading-7 text-[#4A4535]">{sub}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

export default function AboutPage() {
  return (
    <PublicPage bare>
      <Suspense>
        <Body />
      </Suspense>
    </PublicPage>
  );
}
