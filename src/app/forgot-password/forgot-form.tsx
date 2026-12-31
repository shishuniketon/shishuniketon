"use client";

import { ArrowLeft, ArrowRight, Check, Info, KeyRound, Loader2, Mail } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { requestReset, type ForgotState } from "./actions";

const TEXT = {
  bn: {
    title: "পাসওয়ার্ড ভুলে গেছেন?",
    sub: "আপনার নিবন্ধিত ইমেইল ঠিকানা দিন, রিসেট লিংক পাঠানো হবে",
    email: "ইমেইল ঠিকানা",
    example: "উদাহরণ: name@email.com",
    submit: "রিসেট লিংক পাঠান",
    pending: "পাঠানো হচ্ছে...",
    note: "শিক্ষার্থী বা অভিভাবকের ইমেইল যুক্ত না থাকলে পাসওয়ার্ড রিসেটের জন্য স্কুল অফিসে যোগাযোগ করুন।",
    back: "লগইন পাতায় ফিরে যান",
    invalid: "সঠিক ইমেইল ঠিকানা দিন।",
    notFound: "এই ইমেইল দিয়ে কোনো অ্যাকাউন্ট পাওয়া যায়নি। নিবন্ধিত ইমেইল দিন, অথবা স্কুল অফিসে যোগাযোগ করুন।",
    failed: "ইমেইল পাঠানো যায়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
    limited: "অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
    expired: "রিসেট লিংকের মেয়াদ শেষ বা লিংকটি সঠিক নয়। আবার অনুরোধ করুন।",
    sentTitle: "ইমেইল পাঠানো হয়েছে",
    sentText: "পাসওয়ার্ড রিসেটের লিংক আপনার ইমেইলে পাঠানো হয়েছে। ইনবক্স ও স্প্যাম ফোল্ডার দেখুন।",
    retry: "আবার চেষ্টা করুন",
  },
  en: {
    title: "Forgot your password?",
    sub: "Enter your registered email address and we will send a reset link",
    email: "Email address",
    example: "Example: name@email.com",
    submit: "Send reset link",
    pending: "Sending...",
    note: "If no email is linked to a student or guardian account, contact the school office to reset the password.",
    back: "Back to login",
    invalid: "Enter a valid email address.",
    notFound: "No account was found for this email. Enter your registered email, or contact the school office.",
    failed: "Could not send the email. Please try again shortly.",
    limited: "Too many attempts. Please try again in a few minutes.",
    expired: "The reset link has expired or is not valid. Request a new one.",
    sentTitle: "Email sent",
    sentText: "A password reset link has been sent to your email. Check your inbox and spam folder.",
    retry: "Try again",
  },
} as const;

const backLink = "mt-6 inline-flex items-center gap-1.5 text-base font-bold text-[#1E2622] transition-colors hover:text-[#8A6410]";

export function ForgotForm({ lang, expired }: { lang: Lang; expired: boolean }) {
  const x = TEXT[lang];
  const [state, action, pending] = useActionState<ForgotState, FormData>(requestReset, {});
  const [again, setAgain] = useState(false);

  if (state.status === "sent" && !again) {
    return (
      <div className="text-center" role="status">
        <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-[#8A6410]">
          <Check size={28} strokeWidth={2.2} aria-hidden />
        </span>
        <h2 className="text-3xl font-extrabold text-[#111815]">{x.sentTitle}</h2>
        <p className="mt-3 text-base font-semibold leading-relaxed text-[#3F4A45]">{x.sentText}</p>
        <button type="button" onClick={() => setAgain(true)} className="mt-6 rounded-full border border-[#C8961E] px-6 py-2.5 text-base font-bold text-[#8A6410] transition-colors hover:bg-[#C8961E] hover:text-[#111111]">
          {x.retry}
        </button>
        <div>
          <Link href="/login" className={backLink}><ArrowLeft size={16} aria-hidden />{x.back}</Link>
        </div>
      </div>
    );
  }

  const message =
    state.status === "invalid" ? x.invalid
    : state.status === "not_found" ? x.notFound
    : state.status === "failed" ? x.failed
    : state.status === "limited" ? x.limited
    : expired ? x.expired
    : null;

  return (
    <>
      <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-[#E8E1D1] bg-[#F4F0E6]">
        <KeyRound className="h-6 w-6 text-[#8A6410]" strokeWidth={1.6} aria-hidden />
      </span>
      <div className="text-center">
        <h2 className="text-3xl font-extrabold text-[#111815] sm:text-[32px]">{x.title}</h2>
        <p className="mt-2 text-base font-semibold text-[#3F4A45]">{x.sub}</p>
      </div>

      <form action={action} className="mt-6">
        <label className="relative block">
          <span className="sr-only">{x.email}</span>
          <Mail aria-hidden size={18} strokeWidth={1.6} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#525C57]" />
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            maxLength={200}
            placeholder={x.email}
            className="w-full rounded-xl border border-[#C8961E]/50 bg-[#FDF9EC] py-3.5 pl-11 pr-4 text-base font-medium text-[#111815] transition-all placeholder:text-[#6B7570] focus:border-[#C8961E] focus:outline-none focus:ring-[3px] focus:ring-[#C8961E]/15"
          />
        </label>
        <p className="ml-1 mt-1.5 text-sm text-[#7A847F]">{x.example}</p>

        {message && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-danger">{message}</p>}

        <button
          disabled={pending}
          onClick={() => setAgain(false)}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#C8961E] py-4 text-lg font-bold text-[#111111] shadow-[0_8px_16px_rgba(200,150,30,0.3)] transition-all hover:bg-[#A97A12] disabled:opacity-60"
        >
          {pending && <Loader2 size={18} className="animate-spin" aria-hidden />}
          {pending ? x.pending : x.submit}
          {!pending && <ArrowRight className="h-4 w-4" aria-hidden />}
        </button>
      </form>

      <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#EAE4D5] bg-[#F7F4EC] p-3.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#C89F4C]" aria-hidden />
        <p className="text-sm font-medium leading-relaxed text-[#4A5550]">{x.note}</p>
      </div>

      <div className="text-center">
        <Link href="/login" className={backLink}><ArrowLeft size={16} aria-hidden />{x.back}</Link>
      </div>
    </>
  );
}
