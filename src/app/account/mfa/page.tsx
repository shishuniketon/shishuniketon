import { Suspense } from "react";
import { CodeForm } from "./forms";

export const metadata = { title: "দ্বিতীয় ধাপের যাচাই" };

export default function MfaPage() {
  return (
    <main className="mx-auto w-full max-w-sm px-4 py-12">
      <h1 className="text-2xl font-bold">দ্বিতীয় ধাপের যাচাই</h1>
      <p className="mb-6 mt-1 text-muted">আপনার অথেনটিকেটর অ্যাপের ৬ সংখ্যার কোডটি দিন।</p>
      <Suspense>
        <CodeForm />
      </Suspense>
    </main>
  );
}
