"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavItem {
  href: string;
  label: string;
}

export function NavLinks({ items, onNavigate, vertical }: { items: NavItem[]; onNavigate?: () => void; vertical?: boolean }) {
  const path = usePathname();
  return (
    <ul className={vertical ? "grid gap-1" : "flex items-center gap-4 whitespace-nowrap xl:gap-6"}>
      {items.map((n) => {
        const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
        return (
          <li key={n.href}>
            <Link
              href={n.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={
                vertical
                  ? `block rounded-md px-3 py-3 text-base ${active ? "bg-paper font-semibold text-[#8A6410]" : "hover:bg-paper"}`
                  : `relative py-1.5 text-[15px] font-semibold text-[#1E2622] transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:bg-brand after:transition-transform after:duration-300 hover:text-[#8A6410] hover:after:scale-x-100 ${active ? "text-[#8A6410] after:scale-x-100" : "after:scale-x-0"}`
              }
            >
              {n.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
