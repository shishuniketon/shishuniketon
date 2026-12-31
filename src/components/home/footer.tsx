import { ChevronRight, Mail, MapPin, Phone } from "lucide-react";
import Link from "next/link";
import { getLang, t } from "@/lib/i18n";
import { getSiteSettings } from "@/lib/site/settings";
import { getPublishedFooterItems, getSystemConfig } from "@/lib/site/school-config";
import { Crest, digits } from "./navbar";

// Lucide no longer ships brand logos, so these two follow its 24px thin-stroke style.
type IconProps = { size?: number; strokeWidth?: number; "aria-hidden"?: boolean };
const svg = (children: React.ReactNode) =>
  function BrandIcon({ size = 16, strokeWidth = 1.6, ...rest }: IconProps) {
    return (
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...rest}>
        {children}
      </svg>
    );
  };
const Facebook = svg(<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8.5A.5.5 0 0 1 14 8z" />);
const Youtube = svg(<><rect x="3" y="6" width="18" height="12" rx="3.5" /><path d="M10.5 9.5v5l4.5-2.5z" /></>);
const Instagram = svg(<><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" /></>);

export async function Footer() {
  const [lang, s, cfg, customLinks] = await Promise.all([getLang(), getSiteSettings(), getSystemConfig(), getPublishedFooterItems()]);
  const d = t(lang);
  const schoolName = lang === "bn" ? cfg.schoolNameBn : cfg.schoolNameEn;
  const links = [
    { href: "/about", label: d.about },
    { href: "/academics", label: d.academics },
    { href: "/admissions", label: d.cardAdmission },
    { href: "/results", label: d.resultPortalLink },
    { href: "/notices", label: d.cardNotice },
    { href: "/#contact", label: d.contact },
    ...customLinks.filter((l) => l.url).map((l) => ({ href: l.url!, label: l.label })),
  ];
  const mapsLink = "https://www.google.com/maps/search/?api=1&query=Taragonj+Upazila+Rangpur+Bangladesh";
  // Keyless Google Maps embed centred on Taragonj. A school-specific embed from the CMS takes priority.
  const mapSrc = s.mapEmbed || "https://www.google.com/maps?q=Taragonj+Upazila,+Rangpur,+Bangladesh&z=13&output=embed";
  const social = [
    s.facebook && { href: s.facebook, label: "Facebook", Icon: Facebook },
    s.instagram && { href: s.instagram, label: "Instagram", Icon: Instagram },
    s.youtube && { href: s.youtube, label: "YouTube", Icon: Youtube },
    { href: `mailto:${cfg.email}`, label: "Email", Icon: Mail },
  ].filter(Boolean) as { href: string; label: string; Icon: (p: IconProps) => React.ReactNode }[];

  return (
    <footer id="contact" className="bg-[#111111] text-on-dark">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-2 lg:grid-cols-[1.1fr_1.2fr_1.2fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            <Crest src={s.logo} name={schoolName} />
            <div className="leading-tight">
              <p className="font-serif text-lg font-bold text-white">{schoolName}</p>
              <p className="text-sm">EIIN: {digits(cfg.eiin, lang)}</p>
            </div>
          </div>
          <p className="mt-4 max-w-[28ch] text-sm leading-6 opacity-90">{d.tagline}</p>
        </div>

        <nav aria-label={d.important}>
          <p className="mb-3 font-semibold text-white">{d.important}</p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[15px] sm:text-base">
            {links.map((l) => (
              <li key={l.href + l.label}>
                <Link href={l.href} className="inline-flex items-center gap-1 hover:text-white hover:underline">
                  <ChevronRight size={14} strokeWidth={1.8} aria-hidden className="text-accent" />
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <address className="text-[15px] not-italic sm:text-base">
          <p className="mb-3 font-semibold text-white">{d.contact}</p>
          <p className="flex gap-2"><MapPin size={16} strokeWidth={1.6} aria-hidden className="mt-0.5 shrink-0 text-accent" />{lang === "bn" ? cfg.addressBn : cfg.addressEn}</p>
          {cfg.phones.map((p) => (
            <p key={p} className="mt-2 flex gap-2"><Phone size={16} strokeWidth={1.6} aria-hidden className="mt-0.5 shrink-0 text-accent" /><a href={`tel:${p}`} className="hover:text-white hover:underline">{digits(p, lang)}</a></p>
          ))}
          <p className="mt-2 flex gap-2"><Mail size={16} strokeWidth={1.6} aria-hidden className="mt-0.5 shrink-0 text-accent" /><a href={`mailto:${cfg.email}`} className="break-all hover:text-white hover:underline">{cfg.email}</a></p>
        </address>

        <div>
          <div className="relative overflow-hidden rounded-xl border border-white/20 bg-[#1B1A16]">
            <iframe title={d.findUs} src={mapSrc} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen className="relative z-10 block h-44 w-full border-0" />
          </div>
          <a href={mapsLink} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm text-[#E3BC5C] underline underline-offset-2 hover:text-white">
            <MapPin size={14} strokeWidth={1.7} aria-hidden className="text-accent" />
            {d.openMap}
          </a>
        </div>
      </div>

      <div className="border-t border-white/15">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs">
          <p>© {cfg.copyright || `${schoolName}. ${d.rights}`}</p>
          <ul className="flex gap-2">
            {social.map(({ href, label, Icon }) => (
              <li key={label}>
                <a href={href} target={href.startsWith("mailto:") ? undefined : "_blank"} rel="noopener noreferrer" aria-label={label} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/30 transition-colors hover:bg-white/10">
                  <Icon size={16} strokeWidth={1.6} aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
