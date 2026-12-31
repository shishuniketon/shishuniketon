import { Bell, LogOut } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { logout } from "@/app/login/actions";
import { StaffSidebar } from "@/components/staff/sidebar";
import { requireRole, STAFF_ROLES } from "@/lib/auth/session";
import { getSystemConfig } from "@/lib/site/school-config";
import { supabaseServer } from "@/lib/supabase/server";

/** Unread count for the bell. Never breaks the page if the notifications table is not there yet. */
async function unreadCount(): Promise<number> {
  try {
    const db = await supabaseServer();
    const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("is_read", false);
    return count ?? 0;
  } catch {
    return 0;
  }
}

const ROLE_BN = { super_admin: "সুপার অ্যাডমিন", admin: "অ্যাডমিন", teacher: "শিক্ষক", student: "শিক্ষার্থী", guardian: "অভিভাবক" } as const;

async function Shell({ children }: { children: React.ReactNode }) {
  const s = await requireRole(STAFF_ROLES);
  const [unread, cfg] = await Promise.all([unreadCount(), getSystemConfig()]);
  return (
    <div className="min-h-screen bg-[#F7EFD9] md:flex print:block print:bg-white">
      <StaffSidebar role={s.role} schoolName={cfg.schoolNameBn} eiin={cfg.eiin} />
      <div className="min-w-0 flex-1">
        <header className="no-print sticky top-0 z-20 hidden items-center justify-end gap-4 border-b border-[#E8D49A] bg-white/90 px-6 py-3 backdrop-blur md:flex">
          <TopActions name={s.fullName} role={ROLE_BN[s.role]} unread={unread} />
        </header>
        <div className="no-print flex items-center justify-end gap-3 border-b border-[#E8D49A] bg-white px-4 py-2 md:hidden">
          <TopActions name={s.fullName} role={ROLE_BN[s.role]} unread={unread} />
        </div>
        <div className="app-surface mx-auto w-full max-w-7xl p-4 md:p-8 print:max-w-none print:p-0">{children}</div>
      </div>
    </div>
  );
}

function TopActions({ name, role, unread }: { name: string; role: string; unread: number }) {
  return (
    <>
      <Link href="/staff/notifications" aria-label={`বিজ্ঞপ্তি${unread ? `, ${unread}টি নতুন` : ""}`} className="relative rounded-full p-2 text-[#111111] transition-colors hover:bg-[#F2DA94]">
        <Bell aria-hidden size={20} strokeWidth={1.8} />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-[#C8961E] px-1 text-center text-[11px] font-bold leading-5 text-[#111111]">{unread}</span>}
      </Link>
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-full bg-[#111111] text-sm font-bold text-[#F2C230]">{name.slice(0, 1)}</span>
        <span className="hidden leading-tight sm:block">
          <span className="block text-sm font-bold text-[#111111]">{name}</span>
          <span className="block text-xs text-[#6B4E0E]">{role}</span>
        </span>
      </div>
      <form action={logout}>
        <button className="inline-flex items-center gap-1.5 rounded-lg border border-[#C8961E] px-3 py-1.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#C8961E]">
          <LogOut aria-hidden size={16} /> লগআউট
        </button>
      </form>
    </>
  );
}

// Auth-gated shell redirects unauthenticated users before rendering children, so skip Cache Components instant-UI validation for /staff/*.
// Every page under this layout also exports `instant = false`: a layout opt-out alone still lets implicit page validation render this
// gate and report its redirect() as a validation error (https://github.com/vercel/next.js/issues/98711).
export const instant = false;

export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return (
    <Suspense fallback={<p className="p-4">লোড হচ্ছে…</p>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
