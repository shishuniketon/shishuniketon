export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { PrintButton } from "@/components/print-button";
import { ADMIN_ROLES, requireRole } from "@/lib/auth/session";
import { normalizeBdPhone } from "@/lib/messaging/whatsapp";
import { SCHOOL, siteUrl } from "@/lib/school";
import { getStudentAdmissionDossier } from "@/lib/services/admission-dossier";
import { getSystemConfig } from "@/lib/site/school-config";
import { getSiteSettings } from "@/lib/site/settings";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { AdmissionSlipClient } from "./admission-slip-client";

export const metadata = { title: "ভর্তি ফর্ম ও লগইন স্লিপ" };

const bn = (n: number | string | null | undefined) => (n == null || n === "" ? "—" : String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]));
const fmtDate = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const d = iso.slice(0, 10).split("-");
  return d.length === 3 ? bn(`${d[2]}/${d[1]}/${d[0]}`) : bn(iso);
};
const GENDER_BN: Record<string, string> = { Boy: "ছাত্র (Male)", Girl: "ছাত্রী (Female)", Male: "ছাত্র", Female: "ছাত্রী" };
const RELATION_BN: Record<string, string> = {
  guardian: "অভিভাবক",
  father: "পিতা",
  mother: "মাতা",
  brother: "ভাই",
  sister: "বোন",
  uncle: "চাচা / মামা",
  other: "অন্যান্য",
};
const FEE_KIND_BN: Record<string, string> = {
  admission: "ভর্তি ফি",
  monthly: "মাসিক বেতন",
  exam: "পরীক্ষার ফি",
  session: "সেশন ফি",
  misc: "অন্যান্য",
};

function Cell({ label, value, span2 = false }: { label: string; value: React.ReactNode; span2?: boolean }) {
  return (
    <tr className={span2 ? "" : ""}>
      <th className="w-[34%] border border-[#D9C58F] bg-[#FDF9EC] px-2.5 py-1.5 text-left text-[11.5px] font-bold text-[#4A4535] print:bg-[#f7f4eb]">
        {label}
      </th>
      <td className="border border-[#D9C58F] px-2.5 py-1.5 text-[12px] font-semibold text-[#111111]">{value || "—"}</td>
    </tr>
  );
}

export default async function StudentAdmissionFormPage({ params }: PageProps<"/staff/setup/students/[id]/admission-form">) {
  await requireRole(ADMIN_ROLES);
  const { id } = await params;
  const db = supabaseAdmin();
  const baseUrl = siteUrl();

  const [dossier, cfg, settings, qrSvg] = await Promise.all([
    getStudentAdmissionDossier(db, id),
    getSystemConfig(),
    getSiteSettings(),
    QRCode.toString(`${baseUrl}/login`, { type: "svg", margin: 0, width: 76 }),
  ]);
  if (!dossier) notFound();

  const { student: s, enrollment: e, guardian: g, applicationNo, resolvedPhotoUrl, subjects, fees } = dossier;
  const schoolNameBn = cfg.schoolNameBn || SCHOOL.name;
  const schoolNameEn = cfg.schoolNameEn || SCHOOL.nameEn;
  const addressBn = cfg.addressBn || SCHOOL.address;
  const eiin = cfg.eiin || SCHOOL.eiin;
  const phones = (cfg.phones?.length ? cfg.phones : SCHOOL.phones).join(", ");
  const email = cfg.email || SCHOOL.email;
  const logo = settings.logo;
  const guardianLoginId = g?.phone ? (normalizeBdPhone(g.phone) ?? g.phone) : null;
  const otherSiblings = (g?.siblings ?? []).filter((x) => x.studentId !== s.id);

  return (
    <main className="mx-auto max-w-[210mm] pb-8 print:m-0 print:max-w-none print:p-0">
      {/* Top Toolbar (hidden on print / PDF) */}
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D9B25A] bg-[#FDF9EC] px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <Link href="/staff/setup/students" className="font-bold text-[#6B4E0E] underline">
            ← শিক্ষার্থী তালিকা
          </Link>
          <span className="text-[#C8961E]">|</span>
          <Link href="/staff/admissions" className="font-semibold text-[#4A4535] underline">
            অনলাইন ভর্তি আবেদন
          </Link>
        </div>
        <PrintButton />
      </div>

      {/* Printable Official A4 Sheet */}
      <article className="sheet relative overflow-hidden bg-white p-2 text-[12px] leading-snug text-[#111111] shadow-md [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:p-1 print:shadow-none">
        <div className="relative border-2 border-[#C8961E] p-4 sm:p-5 print:p-3.5">
          {/* Subtle Center Watermark */}
          <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="h-72 w-72 object-contain opacity-[0.055]" />
            ) : (
              <span
                className="text-center font-serif text-5xl font-bold text-[#8A6410] opacity-[0.05]"
                style={{ transform: "rotate(-22deg)" }}
              >
                {cfg.watermarkText?.trim() || schoolNameBn}
              </span>
            )}
          </div>

          {/* Official Letterhead with School Logo + Info + Student Photo */}
          <header className="relative flex items-start gap-3 border-b-[3px] border-double border-[#111111] pb-3">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center">
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logo} alt={schoolNameBn} className="h-20 w-20 object-contain" />
              ) : (
                <span
                  aria-hidden
                  className="flex h-20 w-20 items-center justify-center rounded-full border-[3px] border-[#C8961E] bg-[#111111] font-serif text-3xl font-bold text-[#F2C230]"
                >
                  {schoolNameBn.slice(0, 1)}
                </span>
              )}
            </div>

            <div className="flex-1 text-center">
              <h1 className="text-[22px] font-extrabold leading-tight text-[#111111] sm:text-[25px]">{schoolNameBn}</h1>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6B4E0E]">{schoolNameEn}</p>
              <p className="mt-0.5 text-[11.5px] text-[#4A4535]">{addressBn}</p>
              <p className="text-[11px] font-semibold text-[#4A4535]">
                EIIN: {bn(eiin)} · মোবাইল: {bn(phones)} · ইমেইল: {email}
              </p>
            </div>

            {/* Passport Photo Frame */}
            <div className="flex h-24 w-20 shrink-0 items-center justify-center overflow-hidden rounded border-2 border-[#C8961E] bg-[#FDF9EC] text-center">
              {resolvedPhotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={resolvedPhotoUrl} alt={s.name_bn || s.name} className="h-full w-full object-cover" />
              ) : (
                <span className="px-1 text-[10px] font-semibold leading-tight text-[#8A7D56]">শিক্ষার্থীর ছবি</span>
              )}
            </div>
          </header>

          {/* Form Banner + Key Academic Badges */}
          <div className="relative mt-3 text-center">
            <p className="inline-block rounded-sm bg-[#111111] px-6 py-1 text-[13px] font-extrabold tracking-wide text-[#F2C230]">
              ভর্তি ফর্ম ও শিক্ষার্থী পরিচিতি পত্র <span lang="en" className="ml-1 text-[10.5px] tracking-widest text-[#E3BC5C]">OFFICIAL ADMISSION FORM</span>
            </p>
          </div>

          <div className="relative mt-2.5 grid grid-cols-2 gap-2 rounded-lg border border-[#C8961E] bg-[#FDF9EC] px-3 py-2 text-[11.5px] sm:grid-cols-4">
            <div>
              <span className="block text-[10px] font-bold text-[#6B4E0E]">ভর্তির শিক্ষাবর্ষ / সাল</span>
              <strong className="text-[13px] font-extrabold text-[#111111]">{e ? bn(e.sessionName) : "—"}</strong>
            </div>
            <div>
              <span className="block text-[10px] font-bold text-[#6B4E0E]">ভর্তিকৃত শ্রেণি ও শাখা</span>
              <strong className="text-[13px] font-extrabold text-[#111111]">
                {e ? `${e.className} · ${e.sectionName}${e.groupName ? ` (${e.groupName})` : ""}` : "—"}
              </strong>
            </div>
            <div>
              <span className="block text-[10px] font-bold text-[#6B4E0E]">শ্রেণি রোল নম্বর</span>
              <strong className="text-[14px] font-extrabold text-[#111111]">{e ? bn(e.roll) : "—"}</strong>
            </div>
            <div>
              <span className="block text-[10px] font-bold text-[#6B4E0E]">শিক্ষার্থী আইডি (Student ID)</span>
              <strong className="font-mono text-[13px] font-extrabold text-[#111111]">{s.student_code}</strong>
            </div>
          </div>

          <div className="relative mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4A4535]">
            <span>
              ভর্তির তারিখ: <b>{fmtDate(s.admission_date || s.created_at)}</b>
              {applicationNo && (
                <>
                  {" · "}অনলাইন আবেদন নং: <b>{applicationNo}</b>
                </>
              )}
            </span>
            <span>
              অবস্থা: <b className={s.is_active ? "text-[#137333]" : "text-danger"}>{s.is_active ? "নিয়মিত / ভর্তিকৃত ✓" : "নিষ্ক্রিয়"}</b>
            </span>
          </div>

          {/* Section 1 & 2 Side-by-Side Detailed Record Tables */}
          <div className="relative mt-2.5 grid gap-3 sm:grid-cols-2">
            {/* Student Personal Details */}
            <div className="break-inside-avoid">
              <h2 className="mb-1 border-b border-[#111111] pb-0.5 text-[12.5px] font-extrabold text-[#111111]">
                ১. শিক্ষার্থীর ব্যক্তিগত ও ঠিকানা তথ্য
              </h2>
              <table className="w-full border-collapse">
                <tbody>
                  <Cell label="নাম (বাংলায়)" value={s.name_bn || "—"} />
                  <Cell label="নাম (English)" value={s.name} />
                  <Cell label="জন্ম তারিখ" value={fmtDate(s.date_of_birth)} />
                  <Cell label="জন্ম নিবন্ধন নং" value={bn(s.birth_reg_no)} />
                  <Cell label="লিঙ্গ" value={s.gender ? (GENDER_BN[s.gender] ?? s.gender) : "—"} />
                  <Cell label="রক্তের গ্রুপ" value={s.blood_group} />
                  <Cell label="ধর্ম / জাতীয়তা" value={[s.religion, s.nationality || "বাংলাদেশি"].filter(Boolean).join(" · ")} />
                  <Cell label="বর্তমান ঠিকানা" value={s.address} />
                  <Cell label="স্থায়ী ঠিকানা" value={s.permanent_address || s.address} />
                  <Cell label="পূর্বের বিদ্যালয়" value={[s.previous_school, s.previous_class].filter(Boolean).join(" · ")} />
                  {s.admission_remarks && <Cell label="বিশেষ মন্তব্য" value={s.admission_remarks} />}
                </tbody>
              </table>
            </div>

            {/* Parents & Guardian Details */}
            <div className="break-inside-avoid">
              <h2 className="mb-1 border-b border-[#111111] pb-0.5 text-[12.5px] font-extrabold text-[#111111]">
                ২. পিতা-মাতা ও অভিভাবকের তথ্য
              </h2>
              <table className="w-full border-collapse">
                <tbody>
                  <Cell label="পিতার নাম" value={s.father_name} />
                  <Cell label="পিতার পেশা ও মোবাইল" value={[s.father_occupation, bn(s.father_phone)].filter((v) => v && v !== "—").join(" · ")} />
                  <Cell label="মাতার নাম" value={s.mother_name} />
                  <Cell label="মাতার পেশা ও মোবাইল" value={[s.mother_occupation, bn(s.mother_phone)].filter((v) => v && v !== "—").join(" · ")} />
                  <Cell label="মনোনীত অভিভাবক" value={g?.name} />
                  <Cell label="অভিভাবকের সম্পর্ক" value={g?.relation ? (RELATION_BN[g.relation] ?? g.relation) : "অভিভাবক"} />
                  <Cell label="অভিভাবকের মোবাইল" value={bn(g?.phone)} />
                  <Cell label="WhatsApp নম্বর" value={bn(g?.whatsapp || g?.phone)} />
                  <Cell label="অভিভাবকের ইমেইল" value={g?.email} />
                  {otherSiblings.length > 0 && (
                    <Cell
                      label="একই অভিভাবকের ভাই-বোন"
                      value={otherSiblings.map((x) => `${x.nameBn || x.name} (${x.current ? `${x.current.className} রোল ${bn(x.current.roll)}` : x.studentCode})`).join(", ")}
                    />
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 3: Class Subjects & Fee Summary */}
          {(subjects.length > 0 || fees.length > 0) && (
            <div className="relative mt-2.5 grid gap-3 break-inside-avoid sm:grid-cols-2">
              {subjects.length > 0 && (
                <div className="rounded border border-[#D9C58F] bg-[#FFFDF8] p-2">
                  <h2 className="text-[12px] font-extrabold text-[#111111]">
                    ৩. শ্রেণির পাঠ্যবিষয় ({e?.className})
                  </h2>
                  <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                    {subjects.map((sub, i) => (
                      <span key={i} className="rounded border border-[#E8D49A] bg-[#FDF9EC] px-2 py-0.5 font-semibold text-[#2B2A25]">
                        {sub.name}
                        {sub.code ? ` (${bn(sub.code)})` : ""} — {bn(sub.fullMarks)}
                        {sub.isOptional ? " · ঐচ্ছিক" : ""}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {fees.length > 0 && (
                <div className="rounded border border-[#D9C58F] bg-[#FFFDF8] p-2">
                  <h2 className="text-[12px] font-extrabold text-[#111111]">
                    ৪. নির্ধারিত ফি কাঠামো ({e?.sessionName ? bn(e.sessionName) : "চলতি বছর"})
                  </h2>
                  <ul className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
                    {fees.map((f, i) => (
                      <li key={i} className="flex items-center justify-between border-b border-dashed border-[#EFEAD9] py-0.5">
                        <span className="text-[#4A4535]">{f.name || FEE_KIND_BN[f.kind] || f.kind}</span>
                        <strong className="text-[#111111]">{bn(f.amount)} ৳</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Section 4/5: Student & Guardian Login Credentials + QR */}
          <AdmissionSlipClient
            studentId={s.id}
            studentCode={s.student_code}
            studentHasLogin={!!s.profile_id}
            guardianId={g?.id ?? null}
            guardianLoginId={guardianLoginId}
            guardianHasLogin={!!g?.hasLogin}
            loginUrl={`${baseUrl}/login`}
            qrSvg={qrSvg}
          />

          {/* Declaration & Signatures */}
          <footer className="relative mt-3 break-inside-avoid pt-1">
            <p className="rounded border border-[#E8D49A] bg-[#FDF9EC] px-2.5 py-1.5 text-[10.5px] leading-snug text-[#4A4535]">
              <b>অঙ্গীকারনামা:</b> আমি এই মর্মে ঘোষণা করছি যে, উপরোক্ত সকল তথ্য সম্পূর্ণ সত্য ও নির্ভুল। আমি ও আমার সন্তান বিদ্যালয়ের যাবতীয় নিয়ম-কানুন, শৃঙ্খলা এবং ফি সংক্রান্ত নীতিমালা মেনে চলতে সম্মত।
            </p>

            <div className="mt-8 grid grid-cols-3 items-end gap-4 text-center text-[11px] font-bold text-[#111111]">
              <div>
                <p className="border-t border-[#111111] pt-1">অভিভাবকের স্বাক্ষর ও তারিখ</p>
              </div>
              <div>
                <p className="border-t border-[#111111] pt-1">ভর্তি ইনচার্জ / অফিস সহকারী</p>
              </div>
              <div>
                {cfg.headSignatureUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cfg.headSignatureUrl} alt={cfg.headSignatureLabel} className="mx-auto mb-1 h-9 object-contain" />
                )}
                <p className="border-t border-[#111111] pt-1">{cfg.headSignatureLabel || "প্রধান শিক্ষক"} (স্বাক্ষর ও সিল)</p>
              </div>
            </div>
          </footer>
        </div>
      </article>
    </main>
  );
}
