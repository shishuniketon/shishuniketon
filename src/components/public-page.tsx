import { Suspense } from "react";
import { Footer } from "./home/footer";
import { LangShell } from "./home/lang-shell";
import { Navbar } from "./home/navbar";

/** Wraps a public page in the shared navbar and footer. Both read the language cookie, so they stream. */
export function PublicPage({ children, width = "max-w-4xl", bare = false }: { children: React.ReactNode; width?: string; bare?: boolean }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-paper" />}>
      <LangShell>
        <Navbar />
        {bare ? <main className="flex-1">{children}</main> : <main className={`mx-auto w-full flex-1 px-4 py-10 md:py-14 ${width}`}>{children}</main>}
        <Footer />
      </LangShell>
    </Suspense>
  );
}

/** Page banner: soft gold panel with the slanted edge used on the home page. */
export function PageTitle({ children, sub }: { children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <header className="relative mb-8 overflow-hidden rounded-2xl border border-[#E8D49A] bg-[linear-gradient(120deg,#FAF2DD_0%,#F2DA94_100%)] px-6 py-9 shadow-sm md:px-10 md:py-12">
      <span aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-[#C8961E]" />
      <span aria-hidden className="absolute inset-y-0 right-0 hidden w-1/3 bg-[#E3BC5C]/60 [clip-path:polygon(35%_0,100%_0,100%_100%,0_100%)] md:block" />
      <h1 className="relative text-3xl font-extrabold text-[#111111] md:text-4xl">{children}</h1>
      {sub && <p className="relative mt-3 max-w-2xl text-base font-medium text-[#4A4535] md:text-lg">{sub}</p>}
      <div aria-hidden className="relative mt-4 h-1 w-20 rounded bg-[#111111]" />
    </header>
  );
}

/** Standard content surface for public pages. */
export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-[#E8D49A] bg-[#FDF9EC] p-6 shadow-sm md:p-8 ${className}`}>{children}</section>;
}
