"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLinks, type NavItem } from "./nav-links";

/** Hamburger drawer for screens below `lg`. Closes on Escape, on link click and on backdrop click. */
export function MobileMenu({ items, openLabel, closeLabel, children }: { items: NavItem[]; openLabel: string; closeLabel: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();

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
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={openLabel}
        aria-expanded={open}
        aria-controls="mobile-drawer"
        className="flex h-11 w-11 items-center justify-center rounded-md border border-line text-ink hover:bg-paper"
      >
        <Menu size={22} strokeWidth={1.6} aria-hidden />
      </button>
      <AnimatePresence>
        {open && (
          <>
            <motion.button
              type="button"
              aria-label={closeLabel}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-40 bg-ink/40"
              initial={{ opacity: reduce ? 1 : 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: reduce ? 1 : 0 }}
            />
            <motion.aside
              id="mobile-drawer"
              role="dialog"
              aria-modal="true"
              className="fixed inset-y-0 right-0 z-50 flex w-[min(86vw,22rem)] flex-col gap-5 overflow-y-auto border-l border-line bg-white p-5 shadow-xl"
              initial={{ x: reduce ? 0 : "100%" }}
              animate={{ x: 0 }}
              exit={{ x: reduce ? 0 : "100%" }}
              transition={{ duration: 0.25, ease: "easeOut" }}
            >
              <button type="button" onClick={() => setOpen(false)} aria-label={closeLabel} className="flex h-11 w-11 items-center justify-center self-end rounded-md border border-line hover:bg-paper">
                <X size={22} strokeWidth={1.6} aria-hidden />
              </button>
              <nav aria-label="Main">
                <NavLinks items={items} vertical onNavigate={() => setOpen(false)} />
              </nav>
              <div className="mt-auto grid gap-3 border-t border-line pt-5">{children}</div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
