import { MailOpen, ShieldCheck, Users } from "lucide-react";
import { Suspense } from "react";
import { AuthShell, type ShellCopy } from "@/components/auth/auth-shell";
import { LangShell } from "@/components/home/lang-shell";
import { getLang, type Lang } from "@/lib/i18n";
import { ForgotForm } from "./forgot-form";

export const metadata = { title: "পাসওয়ার্ড পুনরুদ্ধার | তারাগঞ্জ শিশু নিকেতন" };

const COPY = {
  bn: {
    badge: "অ্যাকাউন্ট নিরাপত্তা",
    headA: "পাসওয়ার্ড ",
    headB: "পুনরুদ্ধার করুন",
    sub: "Secure Account Recovery",
    features: [
      { icon: MailOpen, text: "ইমেইলে রিসেট লিংক" },
      { icon: ShieldCheck, text: "দ্রুত যাচাইকরণ" },
      { icon: Users, text: "অফিস সহায়তা" },
    ],
  },
  en: {
    badge: "Account Security",
    headA: "Recover your ",
    headB: "password",
    sub: "পাসওয়ার্ড পুনরুদ্ধার করুন",
    features: [
      { icon: MailOpen, text: "Reset link by email" },
      { icon: ShieldCheck, text: "Quick verification" },
      { icon: Users, text: "Office support" },
    ],
  },
} satisfies Record<Lang, ShellCopy>;

async function ForgotContent({ searchParams }: Pick<PageProps<"/forgot-password">, "searchParams">) {
  const [lang, { expired }] = await Promise.all([getLang(), searchParams]);
  return (
    <AuthShell lang={lang} copy={COPY[lang]}>
      <ForgotForm lang={lang} expired={expired === "1"} />
    </AuthShell>
  );
}

export default function ForgotPasswordPage(props: PageProps<"/forgot-password">) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7EFD9]" />}>
      <LangShell>
        <ForgotContent searchParams={props.searchParams} />
      </LangShell>
    </Suspense>
  );
}
