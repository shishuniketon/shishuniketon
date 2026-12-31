"use client";

import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, User } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { login, type LoginState } from "./actions";

const TEXT = {
  bn: {
    title: "পোর্টালে লগইন করুন",
    sub: "শিক্ষার্থী, অভিভাবক, শিক্ষক ও অ্যাডমিন",
    tabGuardian: "শিক্ষার্থী / অভিভাবক",
    tabStaff: "শিক্ষক / অ্যাডমিন",
    idGuardian: "আইডি বা মোবাইল নম্বর",
    idStaff: "ইমেইল ঠিকানা",
    password: "পাসওয়ার্ড",
    forgot: "পাসওয়ার্ড ভুলে গেছেন?",
    submit: "লগইন করুন",
    pending: "অপেক্ষা করুন...",
    help: "সাহায্যের জন্য স্কুল অফিসে যোগাযোগ করুন",
    show: "পাসওয়ার্ড দেখান",
    hide: "পাসওয়ার্ড লুকান",
  },
  en: {
    title: "Log in to the portal",
    sub: "Students, guardians, teachers and admins",
    tabGuardian: "Student / Guardian",
    tabStaff: "Teacher / Admin",
    idGuardian: "ID or mobile number",
    idStaff: "Email address",
    password: "Password",
    forgot: "Forgot password?",
    submit: "Log in",
    pending: "Please wait...",
    help: "For help, contact the school office",
    show: "Show password",
    hide: "Hide password",
  },
} as const;

const input =
  "w-full rounded-xl border border-[#C9D0CC] bg-[#FDF9EC] py-3.5 pl-11 pr-4 text-base font-medium text-[#111815] transition-all placeholder:text-[#6B7570] focus:border-[#C8961E] focus:outline-none focus:ring-[3px] focus:ring-[#C8961E]/15";

export function LoginForm({ next, lang }: { next: string; lang: Lang }) {
  const x = TEXT[lang];
  const [state, action, pending] = useActionState<LoginState, FormData>(login, {});
  const [staff, setStaff] = useState(false);
  const [show, setShow] = useState(false);

  const tab = (active: boolean) =>
    `rounded-lg py-3 text-base font-bold transition-all ${active ? "bg-[#C8961E] text-[#111111] shadow-sm" : "text-[#4A5550] hover:text-[#111815]"}`;

  return (
    <>
      <div role="tablist" className="mb-6 mt-6 grid grid-cols-2 rounded-xl bg-[#ECE9E2] p-1">
        <button type="button" role="tab" aria-selected={!staff} onClick={() => setStaff(false)} className={tab(!staff)}>{x.tabGuardian}</button>
        <button type="button" role="tab" aria-selected={staff} onClick={() => setStaff(true)} className={tab(staff)}>{x.tabStaff}</button>
      </div>

      <form action={action} className="grid gap-4">
        <input type="hidden" name="next" value={next} />
        <label className="relative block">
          <span className="sr-only">{staff ? x.idStaff : x.idGuardian}</span>
          {staff ? (
            <Mail aria-hidden size={18} strokeWidth={1.6} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#525C57]" />
          ) : (
            <User aria-hidden size={18} strokeWidth={1.6} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#525C57]" />
          )}
          <input
            name="identifier"
            autoComplete="username"
            inputMode={staff ? "email" : "text"}
            required
            placeholder={staff ? x.idStaff : x.idGuardian}
            className={input}
          />
        </label>

        <div>
          <label className="relative block">
            <span className="sr-only">{x.password}</span>
            <Lock aria-hidden size={18} strokeWidth={1.6} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#525C57]" />
            <input
              name="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              required
              placeholder={x.password}
              className={`${input} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? x.hide : x.show}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-[#525C57] hover:text-[#8A6410]"
            >
              {show ? <EyeOff size={18} strokeWidth={1.6} aria-hidden /> : <Eye size={18} strokeWidth={1.6} aria-hidden />}
            </button>
          </label>
          <div className="mt-2 text-right">
            <Link href="/forgot-password" className="text-sm font-bold text-[#3F4A45] hover:text-[#8A6410]">{x.forgot}</Link>
          </div>
        </div>

        {state.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-danger">{state.error}</p>}

        <button
          disabled={pending}
          className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#C8961E] py-4 text-lg font-bold text-[#111111] shadow-[0_8px_16px_rgba(200,150,30,0.3)] transition-all hover:bg-[#A97A12] disabled:opacity-60"
        >
          {pending && <Loader2 size={18} className="animate-spin" aria-hidden />}
          {pending ? x.pending : x.submit}
          {!pending && <ArrowRight className="h-4 w-4" aria-hidden />}
        </button>
      </form>
      <p className="mt-5 text-center text-sm font-semibold text-[#3F4A45]">{x.help}</p>
    </>
  );
}
