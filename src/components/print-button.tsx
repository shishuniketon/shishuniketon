"use client";

import { Printer } from "lucide-react";

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#111111] px-5 text-sm font-bold text-[#F2C230] shadow-sm transition-colors hover:bg-[#2B2A25]">
      <Printer aria-hidden size={16} />
      প্রিন্ট / PDF ডাউনলোড
    </button>
  );
}
