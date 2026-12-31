"use client";

import { useActionState, useState } from "react";
import { startEnroll, verifyEnroll, verifyLogin, type CodeState, type EnrollStart } from "./actions";

const field = "mt-1 block h-12 w-full border border-line bg-[#FDF9EC] px-3 text-center text-xl tracking-widest";

export function CodeForm() {
  const [state, action, pending] = useActionState<CodeState, FormData>(verifyLogin, {});
  return (
    <form action={action} className="grid gap-4">
      <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus className={field} />
      {state.error && <p role="alert" className="text-danger">{state.error}</p>}
      <button disabled={pending} className="h-12 rounded-lg bg-brand px-6 font-bold text-[#111111] disabled:opacity-60">যাচাই করুন</button>
    </form>
  );
}

export function EnrollPanel() {
  const [start, setStart] = useState<EnrollStart | null>(null);
  const [busy, setBusy] = useState(false);
  const [state, action, pending] = useActionState<CodeState, FormData>(verifyEnroll, {});

  if (!start?.factorId) {
    return (
      <div className="grid gap-3">
        {start?.error && <p role="alert" className="text-danger">{start.error}</p>}
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setStart(await startEnroll());
            setBusy(false);
          }}
          className="h-12 rounded-lg bg-brand px-6 font-bold text-[#111111] disabled:opacity-60"
        >
          শুরু করুন
        </button>
      </div>
    );
  }
  return (
    <form action={action} className="grid gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={start.qr} alt="অথেনটিকেটর QR কোড" width={200} height={200} className="border border-line bg-[#FDF9EC] p-2" />
      <p className="text-sm text-muted">স্ক্যান করতে না পারলে এই কীটি লিখুন: <code className="break-all">{start.secret}</code></p>
      <input type="hidden" name="factorId" value={start.factorId} />
      <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required placeholder="৬ সংখ্যার কোড" className={field} />
      {state.error && <p role="alert" className="text-danger">{state.error}</p>}
      <button disabled={pending} className="h-12 rounded-lg bg-brand px-6 font-bold text-[#111111] disabled:opacity-60">নিশ্চিত করুন</button>
    </form>
  );
}
