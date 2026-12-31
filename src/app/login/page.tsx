import { BellRing, FileSpreadsheet, Users } from "lucide-react";
import { Suspense } from "react";
import { AuthShell, type ShellCopy } from "@/components/auth/auth-shell";
import { LangShell } from "@/components/home/lang-shell";
import { getLang, type Lang } from "@/lib/i18n";
import { LoginForm } from "./login-form";

export const metadata = { title: "লগইন | তারাগঞ্জ শিশু নিকেতন" };

const COPY = {
  bn: {
    badge: "ডিজিটাল শিক্ষা পোর্টাল",
    headA: "জ্ঞানের আলোয় ",
    headB: "গড়ি ভবিষ্যৎ",
    sub: "Shape Your Future with Knowledge",
    features: [
      { icon: FileSpreadsheet, text: "ডিজিটাল ফলাফল ও মার্কশিট" },
      { icon: BellRing, text: "দৈনিক উপস্থিতি ও নোটিশ" },
      { icon: Users, text: "অভিভাবক ও শিক্ষক পোর্টাল" },
    ],
    heading: "পোর্টালে লগইন করুন",
    sub2: "শিক্ষার্থী, অভিভাবক, শিক্ষক ও অ্যাডমিন",
  },
  en: {
    badge: "Digital Education Portal",
    headA: "Shape the future ",
    headB: "with knowledge",
    sub: "জ্ঞানের আলোয় গড়ি ভবিষ্যৎ",
    features: [
      { icon: FileSpreadsheet, text: "Digital results & marksheets" },
      { icon: BellRing, text: "Daily attendance & notices" },
      { icon: Users, text: "Guardian & teacher portal" },
    ],
    heading: "Log in to the portal",
    sub2: "Students, guardians, teachers and admins",
  },
} satisfies Record<Lang, ShellCopy & { heading: string; sub2: string }>;

async function Form({ searchParams, lang }: Pick<PageProps<"/login">, "searchParams"> & { lang: Lang }) {
  const { next } = await searchParams;
  return <LoginForm next={typeof next === "string" ? next : ""} lang={lang} />;
}

async function LoginContent(props: PageProps<"/login">) {
  const lang = await getLang();
  const c = COPY[lang];
  return (
    <AuthShell lang={lang} copy={c}>
      <div className="text-center">
        <h2 className="text-3xl font-extrabold text-[#111815] sm:text-[32px]">{c.heading}</h2>
        <p className="mt-2 text-base font-semibold text-[#3F4A45]">{c.sub2}</p>
      </div>
      <Suspense>
        <Form searchParams={props.searchParams} lang={lang} />
      </Suspense>
    </AuthShell>
  );
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7EFD9]" />}>
      <LangShell>
        <LoginContent {...props} />
      </LangShell>
    </Suspense>
  );
}
