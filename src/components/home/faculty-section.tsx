import { ArrowRight, GraduationCap } from "lucide-react";
import Link from "next/link";
import { Reveal } from "@/components/motion";
import type { Dict, Lang } from "@/lib/i18n";
import type { HomeData } from "@/lib/site/home";

/** Displays active teachers added in the system when enabled in Home CMS. */
export function FacultySection({ faculty, dict, lang }: { faculty: HomeData["faculty"]; dict: Dict; lang: Lang }) {
  if (faculty.length === 0) return null;
  return (
    <section className="bg-white py-16">
      <div className="mx-auto max-w-7xl px-4">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold text-[#111815] md:text-3xl">{dict.faculty}</h2>
            <p className="mt-1 text-sm text-[#525C57]">
              {lang === "bn" ? "অভিজ্ঞ ও নিবেদিতপ্রাণ শিক্ষকমণ্ডলীর তত্ত্বাবধানে পাঠদান।" : "Guided by dedicated and experienced educators."}
            </p>
          </div>
          <Link href="/about#leadership" className="inline-flex items-center gap-1 text-sm font-bold text-[#8A6410] underline-offset-2 hover:text-[#111111] hover:underline">
            {lang === "bn" ? "সব শিক্ষক দেখুন" : "View all"} <ArrowRight size={15} aria-hidden />
          </Link>
        </div>

        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {faculty.slice(0, 6).map((f, i) => (
            <li key={f.id}>
              <Reveal delay={i * 0.04} className="h-full">
                <article className="flex h-full items-center gap-4 rounded-2xl border border-[#E8D49A] bg-[#FDF9EC] p-5 shadow-xs">
                  {f.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={f.photo} alt={f.name} className="h-16 w-16 shrink-0 rounded-xl object-cover ring-1 ring-[#D9B25A]" />
                  ) : (
                    <span aria-hidden className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#111111] text-[#F2C230]">
                      <GraduationCap size={26} strokeWidth={1.6} />
                    </span>
                  )}
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-extrabold text-[#111111]">{f.name}</h3>
                    {f.designation && <p className="text-sm font-semibold text-[#6B4E0E]">{f.designation}</p>}
                    {f.qualification && <p className="mt-0.5 truncate text-xs text-[#525C57]">{f.qualification}</p>}
                  </div>
                </article>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
