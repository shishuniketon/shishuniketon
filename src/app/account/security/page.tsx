import { Suspense } from "react";
import { EnrollPanel } from "../mfa/forms";

export const metadata = { title: "অথেনটিকেটর চালু করুন" };

export default function SecurityPage() {
  return (
    <main className="mx-auto w-full max-w-sm px-4 py-12">
      <h1 className="text-2xl font-bold">অথেনটিকেটর চালু করুন</h1>
      <p className="mb-6 mt-1 text-muted">অ্যাডমিনদের জন্য এটি বাধ্যতামূলক। Google Authenticator বা অনুরূপ অ্যাপে QR কোডটি স্ক্যান করুন।</p>
      <Suspense>
        <EnrollPanel />
      </Suspense>
    </main>
  );
}
