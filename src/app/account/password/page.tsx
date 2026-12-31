import { Suspense } from "react";
import { PasswordForm } from "./password-form";

export const metadata = { title: "পাসওয়ার্ড পরিবর্তন" };

export default function PasswordPage() {
  return (
    <main className="mx-auto w-full max-w-sm px-4 py-12">
      <h1 className="text-2xl font-bold">নতুন পাসওয়ার্ড দিন</h1>
      <p className="mb-6 mt-1 text-muted">প্রথমবার লগইনের পর পাসওয়ার্ড পরিবর্তন করতে হবে।</p>
      <Suspense>
        <PasswordForm />
      </Suspense>
    </main>
  );
}
