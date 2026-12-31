import Link from "next/link";
import { Suspense } from "react";
import { logout } from "@/app/login/actions";
import { requireRole } from "@/lib/auth/session";

async function Shell({ children }: { children: React.ReactNode }) {
  const s = await requireRole(["student", "guardian"]);
  return (
    <>
      <header className="sticky top-0 z-20 flex items-center justify-between border-b-2 border-[#C8961E] bg-[#111111] px-4 py-3 text-sm font-semibold text-white [&_a]:transition-colors [&_a:hover]:text-[#F2C230]">
        <Link href="/portal" className="text-base font-extrabold text-[#F2C230]">আমার পোর্টাল</Link>
        <div className="flex items-center gap-3">
          <span>{s.fullName}</span>
          <form action={logout}><button className="rounded-md border border-[#C8961E] px-3 py-1 transition-colors hover:bg-[#C8961E] hover:text-[#111111]">লগআউট</button></form>
        </div>
      </header>
      <div className="app-surface mx-auto w-full max-w-7xl p-4 md:p-8">{children}</div>
    </>
  );
}

// Auth-gated shell redirects unauthenticated users before rendering children, so skip Cache Components instant-UI validation for /portal/*.
// The page also exports `instant = false`: a layout opt-out alone still lets implicit page validation render this gate and report
// its redirect() as a validation error (https://github.com/vercel/next.js/issues/98711).
export const instant = false;

export default function PortalLayout({ children }: LayoutProps<"/portal">) {
  return (
    <Suspense fallback={<p className="p-4">লোড হচ্ছে…</p>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
