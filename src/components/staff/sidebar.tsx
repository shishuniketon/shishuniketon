"use client";

import {
  ArrowUpRight,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  ClipboardList,
  DatabaseBackup,
  FileText,
  GraduationCap,
  HelpCircle,
  History,
  House,
  Image as ImageIcon,
  Inbox,
  Layers,
  LayoutDashboard,
  Megaphone,
  Menu,
  MessageSquare,
  Rocket,
  School,
  Settings,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Role } from "@/lib/auth/session";

type Item = { href: string; label: string; icon: typeof House; exact?: boolean };
type Group = { title: string; items: Item[] };

function groups(role: Role): Group[] {
  const admin = role === "admin" || role === "super_admin";
  const superAdmin = role === "super_admin";

  const g: Group[] = [
    {
      title: "প্রধান",
      items: [
        { href: "/staff", label: "ড্যাশবোর্ড", icon: LayoutDashboard, exact: true },
        { href: "/staff/guide", label: "সহজ ব্যবহার গাইড", icon: HelpCircle },
      ],
    },
  ];

  if (admin) {
    g.push({
      title: "বিদ্যালয় সেটআপ",
      items: [
        { href: "/staff/setup/classes", label: "শিক্ষাবর্ষ ও শ্রেণি", icon: School },
        { href: "/staff/setup/sections", label: "শাখা", icon: Layers },
        { href: "/staff/setup/subjects", label: "বিষয় ও পূর্ণমান", icon: BookOpen },
        { href: "/staff/setup/students", label: "শিক্ষার্থী ও অভিভাবক", icon: GraduationCap },
        { href: "/staff/setup/promotion", label: "শ্রেণি উত্তীর্ণ (প্রমোশন)", icon: ArrowUpRight },
        { href: "/staff/setup/teachers", label: "শিক্ষক ও দায়িত্ব", icon: Users },
      ],
    });
  }

  g.push({
    title: "দৈনন্দিন কার্যক্রম",
    items: [
      { href: "/staff/exams/quick", label: "দ্রুত রেজাল্ট ও লাইভ প্রকাশ", icon: Rocket },
      { href: "/staff/exams", label: "পরীক্ষা ও ফলাফল", icon: ClipboardList },
      { href: "/staff/attendance", label: "দৈনিক উপস্থিতি", icon: CalendarCheck },
      { href: "/staff/routines", label: "ক্লাস ও পরীক্ষার রুটিন", icon: CalendarClock },
      ...(admin
        ? [
            { href: "/staff/admissions", label: "ভর্তি আবেদন", icon: UserPlus },
            { href: "/staff/fees", label: "ফি, রসিদ ও হিসাব", icon: Wallet },
          ]
        : []),
      { href: "/staff/requests", label: "অনুরোধ ও অনুমোদন", icon: Inbox },
      ...(admin ? [{ href: "/staff/communication", label: "WhatsApp ও ইমেইল", icon: MessageSquare }] : []),
    ],
  });

  if (admin) {
    g.push({
      title: "ওয়েবসাইট সম্পাদনা",
      items: [
        { href: "/staff/cms/home", label: "হোমপেজ ও লোগো", icon: House },
        { href: "/staff/cms/notices", label: "নোটিশ ও ইভেন্ট", icon: Megaphone },
        { href: "/staff/cms/gallery", label: "গ্যালারি ও ফুটার", icon: ImageIcon },
        { href: "/staff/cms/pages", label: "তথ্য পাতা ও কমিটি", icon: FileText },
      ],
    });
  }

  if (superAdmin) {
    g.push({
      title: "সুপার অ্যাডমিন নিয়ন্ত্রণ",
      items: [
        { href: "/staff/super/users", label: "অ্যাডমিন ও ইউজার", icon: ShieldCheck },
        { href: "/staff/super/settings", label: "সিস্টেম ও মার্কশিট সেটিংস", icon: Settings },
        { href: "/staff/super/audit", label: "কাজের ইতিহাস (Audit)", icon: History },
        { href: "/staff/super/backup", label: "ব্যাকআপ ও এক্সপোর্ট", icon: DatabaseBackup },
      ],
    });
  }

  return g;
}

const ROLE_SUB: Record<Role, string> = {
  super_admin: "সুপার অ্যাডমিন প্যানেল",
  admin: "অ্যাডমিন প্যানেল",
  teacher: "শিক্ষক প্যানেল",
  student: "পোর্টাল",
  guardian: "পোর্টাল",
};

function Brand({ role, schoolName }: { role: Role; schoolName: string }) {
  return (
    <Link href="/staff" className="flex items-center gap-3 px-5 py-4">
      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[#C8961E] bg-[#1C1C1C] font-serif text-lg font-bold text-[#F2C230]">
        {schoolName.slice(0, 1)}
      </span>
      <span className="leading-tight">
        <span className="block text-[14px] font-extrabold text-white">{schoolName}</span>
        <span className="block text-[11px] font-semibold tracking-wider text-[#E3BC5C]">{ROLE_SUB[role]}</span>
      </span>
    </Link>
  );
}

function Nav({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="অ্যাডমিন মেনু" className="flex-1 overflow-y-auto px-3 pb-6">
      {groups(role).map((g) => (
        <div key={g.title} className="mt-4 first:mt-1">
          <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-white/45">{g.title}</p>
          <ul className="grid gap-0.5">
            {g.items.map(({ href, label, icon: Icon, exact }) => {
              const active = exact
                ? path === href
                : href === "/staff/exams"
                  ? path === href || (path.startsWith(`${href}/`) && !path.startsWith("/staff/exams/quick"))
                  : path === href || path.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-semibold transition-colors ${
                      active ? "bg-[linear-gradient(90deg,#C8961E,#E3BC5C)] text-[#111111] shadow-sm" : "text-white/80 hover:bg-white/[0.06] hover:text-[#F2C230]"
                    }`}
                  >
                    <Icon aria-hidden size={17} strokeWidth={1.8} className={active ? "text-[#111111]" : "text-[#C8961E] group-hover:text-[#F2C230]"} />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Left sidebar on desktop, slide-in drawer on phones. */
export function StaffSidebar({ role, schoolName = "তারাগঞ্জ শিশু নিকেতন", eiin = "১৩১০২৮" }: { role: Role; schoolName?: string; eiin?: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <div className="no-print sticky top-0 z-30 flex items-center justify-between border-b-2 border-[#C8961E] bg-[#111111] pr-3 md:hidden">
        <Brand role={role} schoolName={schoolName} />
        <button type="button" onClick={() => setOpen(true)} aria-label="মেনু খুলুন" aria-expanded={open} className="rounded-lg p-2 text-[#F2C230] hover:bg-white/10">
          <Menu aria-hidden size={24} />
        </button>
      </div>

      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-[#C8961E]/40 bg-[#111111] md:flex">
        <Brand role={role} schoolName={schoolName} />
        <div aria-hidden className="mx-5 mb-2 h-px bg-gradient-to-r from-[#C8961E] via-[#C8961E]/40 to-transparent" />
        <Nav role={role} />
        <div className="flex items-center justify-between border-t border-white/10 px-5 py-3 text-[11px] text-white/45">
          <span>EIIN {eiin}</span>
          <Link href="/" className="underline hover:text-[#F2C230]">পাবলিক সাইট</Link>
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="অ্যাডমিন মেনু">
          <button type="button" aria-label="মেনু বন্ধ করুন" onClick={() => setOpen(false)} className="absolute inset-0 bg-black/60" />
          <aside className="relative flex h-full w-72 max-w-[85vw] flex-col bg-[#111111] shadow-2xl">
            <div className="flex items-center justify-between pr-3">
              <Brand role={role} schoolName={schoolName} />
              <button type="button" onClick={() => setOpen(false)} aria-label="মেনু বন্ধ করুন" className="rounded-lg p-2 text-[#F2C230] hover:bg-white/10">
                <X aria-hidden size={22} />
              </button>
            </div>
            <Nav role={role} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
    </>
  );
}
