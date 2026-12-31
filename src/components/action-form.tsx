"use client";

import { useActionState } from "react";
import type { AdmissionReceipt } from "@/lib/auth/admission-slip";
import { AdmissionReceiptBanner } from "@/components/staff/admission-receipt-banner";

export interface ActionState {
  error?: string;
  ok?: string;
  admission?: AdmissionReceipt;
}

export function ActionForm({
  action,
  children,
  submit,
  className = "grid gap-3",
}: {
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
  children?: React.ReactNode;
  submit: string;
  className?: string;
}) {
  const [state, run, pending] = useActionState<ActionState, FormData>(action, {});
  return (
    <form action={run} className={className}>
      {children}
      {state.error && <p role="alert" className="text-danger">{state.error}</p>}
      {state.admission ? (
        <AdmissionReceiptBanner receipt={state.admission} />
      ) : (
        state.ok && <p role="status" className="whitespace-pre-line text-[#8A6410]">{state.ok}</p>
      )}
      <button disabled={pending} className="h-10 justify-self-start rounded-lg bg-brand px-5 font-bold text-[#111111] disabled:opacity-60">
        {pending ? "অপেক্ষা করুন…" : submit}
      </button>
    </form>
  );
}

export const inputCls = "mt-1 block h-10 w-full border border-line bg-[#FDF9EC] px-2";

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      {label}
      {children}
    </label>
  );
}
