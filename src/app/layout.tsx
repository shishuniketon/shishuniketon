import type { Metadata } from "next";
import { Hind_Siliguri, Inter, Noto_Serif_Bengali, Playfair_Display } from "next/font/google";
import "./globals.css";

// Bangla: Noto Serif Bengali (headings) + Hind Siliguri (body). English: Playfair Display + Inter.
// display: "swap" avoids FOIT (invisible text) while Bengali subsets download.
const bnBody = Hind_Siliguri({ variable: "--font-body", subsets: ["bengali", "latin"], weight: ["400", "600", "700"], display: "swap" });
const bnHead = Noto_Serif_Bengali({ variable: "--font-heading", subsets: ["bengali", "latin"], weight: ["500", "700"], display: "swap" });
const enHead = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], weight: ["500", "600", "700"], display: "swap" });
const enBody = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "তারাগঞ্জ শিশু নিকেতন · Taragonj Shishu Niketon",
  description: "Taragonj Shishu Niketon, Taragonj, Rangpur. EIIN 131028. Play to Class 10 (SSC).",
  icons: {
    icon: "/logo.svg",
    shortcut: "/logo.svg",
    apple: "/logo.svg",
  },
};

/**
 * Some browser security extensions (e.g. Bitdefender) stamp every <div> with `bis_skin_checked` before React
 * hydrates, which floods the dev console with hydration warnings. This strips that attribute as soon as it
 * appears. It only touches that one attribute, so a real hydration bug is still reported.
 */
const STRIP_EXTENSION_ATTRS = `(function(){var A=["bis_skin_checked","bis_register"];function c(n){if(!n||n.nodeType!==1)return;for(var i=0;i<A.length;i++){if(n.hasAttribute(A[i]))n.removeAttribute(A[i]);var l=n.querySelectorAll("["+A[i]+"]");for(var j=0;j<l.length;j++)l[j].removeAttribute(A[i]);}}c(document.documentElement);new MutationObserver(function(m){for(var i=0;i<m.length;i++){var r=m[i];if(r.type==="attributes")r.target.removeAttribute(r.attributeName);else for(var j=0;j<r.addedNodes.length;j++)c(r.addedNodes[j]);}}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:A});})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="bn" data-scroll-behavior="smooth" className={`${bnBody.variable} ${bnHead.variable} ${enHead.variable} ${enBody.variable} h-full antialiased`}>
      <head>
        {process.env.NODE_ENV === "development" && <script dangerouslySetInnerHTML={{ __html: STRIP_EXTENSION_ATTRS }} />}
      </head>
      <body suppressHydrationWarning className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
