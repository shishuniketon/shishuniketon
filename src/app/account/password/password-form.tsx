"use client";

import { useActionState } from "react";
import { changePassword, type PwState } from "./actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState<PwState, FormData>(changePassword, {});
  const field = "mt-1 block h-12 w-full rounded-xl border border-[#D9C58F] bg-[#FDF9EC] px-3 text-base font-medium focus:border-[#C8961E] focus:outline-none focus:ring-[3px] focus:ring-[#C8961E]/20";
  return (
    <form action={action} className="grid gap-4">
      <label>
        নতুন পাসওয়ার্ড
        <input name="password" type="password" minLength={8} autoComplete="new-password" required className={field} />
      </label>
      <label>
        আবার লিখুন
        <input name="confirm" type="password" minLength={8} autoComplete="new-password" required className={field} />
      </label>
      {state.error && <p role="alert" className="text-danger">{state.error}</p>}
      <button disabled={pending} className="h-12 rounded-lg bg-brand px-6 text-base font-bold text-[#111111] disabled:opacity-60">
        সংরক্ষণ করুন
      </button>
    </form>
  );
}
