import QRCode from "qrcode";
import { DEFAULT_GRADE_SCALE } from "@/lib/grading/types";
import type { Marksheet } from "@/lib/results/public";
import { SCHOOL } from "@/lib/school";
import { getSystemConfig } from "@/lib/site/school-config";
import { getSiteSettings } from "@/lib/site/settings";

const KIND: Record<string, string> = { mcq: "MCQ", cq: "CQ", practical: "ব্যবহারিক", viva: "মৌখিক", total: "প্রাপ্ত" };
const STATUS_BN: Record<string, string> = { pass: "উত্তীর্ণ ✓", fail: "অনুত্তীর্ণ", incomplete: "অসম্পূর্ণ", withheld: "ফলাফল স্থগিত" };
const bn = (n: number | string | null | undefined) =>
  n == null ? "—" : String(n).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
const fmt = (n: number | null | undefined, d = 2) => (n == null ? "—" : bn(Number.isInteger(n) ? n : n.toFixed(d)));
const date = (iso: string | null) => (iso ? bn(new Date(iso).toISOString().slice(0, 10).split("-").reverse().join("/")) : "—");

function CornerAccent({ pos }: { pos: "tl" | "tr" | "bl" | "br" }) {
  const cls =
    pos === "tl"
      ? "left-1.5 top-1.5 border-l-[3px] border-t-[3px]"
      : pos === "tr"
        ? "right-1.5 top-1.5 border-r-[3px] border-t-[3px]"
        : pos === "bl"
          ? "left-1.5 bottom-1.5 border-b-[3px] border-l-[3px]"
          : "right-1.5 bottom-1.5 border-b-[3px] border-r-[3px]";
  return <span aria-hidden className={`pointer-events-none absolute h-4 w-4 border-[#111111] ${cls}`} />;
}

export async function MarksheetView({
  sheet,
  school,
  verifyUrl,
}: {
  sheet: Marksheet;
  school: { name: string; eiin: string; address: string };
  verifyUrl: string;
}) {
  const [qr, settings, cfg] = await Promise.all([
    QRCode.toString(verifyUrl, { type: "svg", margin: 0, width: 88 }),
    getSiteSettings(),
    getSystemConfig(),
  ]);
  const logo = settings.logo;
  const watermark = cfg.watermarkText?.trim() || school.name;
  const schoolNameEn = cfg.schoolNameEn || SCHOOL.nameEn;
  const phones = (cfg.phones?.length ? cfg.phones : SCHOOL.phones).join(", ");
  const email = cfg.email || SCHOOL.email;

  const kinds = [...new Set(sheet.subjects.flatMap((s) => s.components.map((c) => c.kind)))].filter((k) => k !== "total");
  const showHighest = sheet.subjects.some((s) => s.highest != null);
  const scale = sheet.gradeScale?.length ? sheet.gradeScale : DEFAULT_GRADE_SCALE;
  const sortedScale = [...scale].sort((a, b) => b.minPercent - a.minPercent);
  const held = sheet.status === "withheld" || (sheet.status === "incomplete" && sheet.subjects.length === 0);
  const isPartialIncomplete = sheet.status === "incomplete" && sheet.subjects.length > 0;
  const failed = sheet.status === "fail";
  const isComment = sheet.evalType === "comment" && sheet.subjects.length === 0;
  const patternId = `ms-bg-${sheet.token.slice(0, 8)}`;

  const kindTotals = new Map<string, { got: number; full: number }>();
  for (const k of kinds) kindTotals.set(k, { got: 0, full: 0 });
  for (const s of sheet.subjects) {
    for (const c of s.components) {
      const agg = kindTotals.get(c.kind);
      if (agg) {
        agg.full += c.full;
        if (!c.absent && c.marks != null) agg.got += c.marks;
      }
    }
  }

  return (
    <article className="sheet relative mx-auto w-full max-w-[210mm] break-inside-avoid overflow-hidden bg-white p-1.5 text-[12px] leading-snug text-[#111111] shadow-lg [-webkit-print-color-adjust:exact] [print-color-adjust:exact] print:p-1 print:shadow-none">
      {/* Outer Ornamental Certificate Border */}
      <div className="relative border-[3px] border-[#111111] bg-[linear-gradient(180deg,#FFFDF7_0%,#FCF5DE_50%,#FFFDF7_100%)] p-1">
        <div className="relative border-[1.5px] border-[#C8961E] p-2.5 sm:p-5 print:p-3.5">
          <CornerAccent pos="tl" />
          <CornerAccent pos="tr" />
          <CornerAccent pos="bl" />
          <CornerAccent pos="br" />

          {/* Security Guilloche Lattice + Diagonal Watermark Background */}
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <pattern id={patternId} width="180" height="120" patternUnits="userSpaceOnUse">
                  <path d="M 0 60 L 90 0 L 180 60 L 90 120 Z" fill="none" stroke="#C8961E" strokeWidth="0.6" strokeOpacity="0.14" />
                  <circle cx="90" cy="60" r="16" fill="none" stroke="#C8961E" strokeWidth="0.5" strokeOpacity="0.1" />
                  <text
                    x="90"
                    y="64"
                    textAnchor="middle"
                    transform="rotate(-22 90 60)"
                    fontSize="11"
                    fontWeight="700"
                    fill="#8A6410"
                    fillOpacity="0.065"
                  >
                    {watermark}
                  </text>
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill={`url(#${patternId})`} />
            </svg>
          </div>

          {/* Centered Bold School Crest / Logo Watermark */}
          <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="h-80 w-80 object-contain opacity-[0.08]" />
            ) : (
              <div
                className="flex h-64 w-64 flex-col items-center justify-center rounded-full border-4 border-dashed border-[#8A6410]/20 text-center opacity-[0.08]"
                style={{ transform: "rotate(-20deg)" }}
              >
                <span className="font-serif text-4xl font-extrabold text-[#111111]">{watermark}</span>
                <span className="mt-1 text-xs font-bold tracking-widest text-[#8A6410]">EIIN: {bn(school.eiin)}</span>
              </div>
            )}
          </div>

          {/* Executive Letterhead */}
          <header className="relative flex items-center gap-2 border-b-[3px] border-double border-[#111111] pb-2.5 sm:gap-3 sm:pb-3 print:gap-3 print:pb-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center sm:h-20 sm:w-20 print:h-20 print:w-20">
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logo} alt={school.name} className="h-12 w-12 object-contain sm:h-20 sm:w-20 print:h-20 print:w-20" />
              ) : (
                <span
                  aria-hidden
                  className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#C8961E] bg-[#111111] font-serif text-xl font-bold text-[#F2C230] sm:h-20 sm:w-20 sm:border-[3px] sm:text-3xl print:h-20 print:w-20 print:border-[3px] print:text-3xl"
                >
                  {school.name.slice(0, 1)}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1 text-center">
              <h1 className="text-[17px] font-extrabold leading-tight text-[#111111] sm:text-[27px] print:text-[26px]">{school.name}</h1>
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#6B4E0E] sm:text-[11px] sm:tracking-widest print:text-[11px] print:tracking-widest">{schoolNameEn}</p>
              <p className="mt-0.5 text-[10px] text-[#4A4535] sm:text-[11.5px] print:text-[11.5px]">{school.address}</p>
              <p className="break-words [overflow-wrap:anywhere] text-[10px] font-semibold text-[#4A4535] sm:text-[11.5px] print:text-[11.5px]">
                EIIN: {bn(school.eiin)} · মোবাইল: {bn(phones)} · {email}
              </p>
            </div>

            {/* Student Photo OR Official Verified Seal on Right */}
            <div className="flex h-12 w-12 shrink-0 items-center justify-center sm:h-20 sm:w-20 print:h-20 print:w-20">
              {sheet.student.photoPath ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={sheet.student.photoPath}
                  alt={sheet.student.name}
                  className="h-12 w-[42px] rounded border-2 border-[#C8961E] bg-white object-cover sm:h-20 sm:w-[68px] print:h-20 print:w-[68px]"
                />
              ) : (
                <div className="flex h-12 w-12 flex-col items-center justify-center rounded-full border-[1.5px] border-[#C8961E] bg-[#FFFDF7] p-0.5 text-center shadow-inner sm:h-[74px] sm:w-[74px] sm:border-2 sm:p-1 print:h-[74px] print:w-[74px] print:border-2 print:p-1">
                  <span className="text-[6.5px] font-extrabold uppercase tracking-wider text-[#6B4E0E] sm:text-[8.5px] print:text-[8.5px]">Official</span>
                  <span className="text-[8.5px] font-extrabold leading-tight text-[#111111] sm:text-[10.5px] print:text-[10.5px]">নম্বরপত্র</span>
                  <span className="text-[6.5px] font-bold text-[#8A6410] sm:text-[8px] print:text-[8px]">EIIN {bn(school.eiin)}</span>
                </div>
              )}
            </div>
          </header>

          {/* Transcript Banner + Student Details (Left) & Tall Compact Result + Grade Scale Box (Right) */}
          <div className="relative mt-2.5 flex flex-col gap-2.5 sm:grid sm:grid-cols-[1fr_164px] sm:items-start print:grid print:grid-cols-[1fr_164px] print:items-start">
            <div className="min-w-0">
              <div className="text-center">
                <p className="inline-block rounded-sm border-b-2 border-[#C8961E] bg-[#111111] px-3.5 py-1 text-[12px] font-extrabold tracking-wide text-[#F2C230] sm:px-5 sm:text-[13.5px] print:px-5 print:text-[13.5px]">
                  একাডেমিক মার্কশিট <span lang="en" className="ml-1 text-[9.5px] font-semibold tracking-wider text-[#E3BC5C] sm:ml-1.5 sm:text-[10.5px] sm:tracking-widest print:ml-1.5 print:text-[10.5px] print:tracking-widest">ACADEMIC TRANSCRIPT</span>
                </p>
                <p className="mt-1 text-[14.5px] font-extrabold text-[#111111] sm:text-[15.5px] print:text-[15.5px]">{sheet.exam.name}</p>
                <p className="text-[11px] text-[#4A4535] sm:text-[11.5px] print:text-[11.5px]">
                  শ্রেণি: <b className="text-[#111111]">{sheet.className}</b> · শিক্ষাবর্ষ: <b className="text-[#111111]">{bn(sheet.exam.session)}</b>
                </p>
              </div>

              {/* Student Details */}
              <table className="mt-2 w-full table-fixed border-collapse text-[10.5px] sm:text-[11.5px] print:text-[11.5px]">
                <tbody>
                  <InfoRow a={["শিক্ষার্থীর নাম", sheet.student.name]} b={["রোল নম্বর", bn(sheet.student.roll)]} />
                  <InfoRow a={["পিতার নাম", sheet.student.father ?? "—"]} b={["শ্রেণি", sheet.className]} />
                  <InfoRow
                    a={["মাতার নাম", sheet.student.mother ?? "—"]}
                    b={sheet.student.section ? ["শাখা", sheet.student.section] : ["শিক্ষাবর্ষ", bn(sheet.exam.session)]}
                  />
                  {sheet.student.section && (
                    <InfoRow
                      a={["শিক্ষার্থী আইডি", bn(sheet.student.code)]}
                      b={sheet.student.group ? ["বিভাগ", sheet.student.group] : ["শিক্ষাবর্ষ", bn(sheet.exam.session)]}
                    />
                  )}
                  {!sheet.student.section && (
                    <InfoRow
                      a={["শিক্ষার্থী আইডি", bn(sheet.student.code)]}
                      b={sheet.student.group ? ["বিভাগ", sheet.student.group] : ["রোল", bn(sheet.student.roll)]}
                    />
                  )}
                  {sheet.attendance && !held && (
                    <InfoRow
                      a={["মোট কর্মদিবস", bn(sheet.attendance.total)]}
                      b={["উপস্থিত দিন", `${bn(sheet.attendance.present)} (${bn(Math.round((sheet.attendance.present / Math.max(1, sheet.attendance.total)) * 100))}%)`]}
                    />
                  )}
                </tbody>
              </table>
            </div>

            <aside className="mx-auto w-full max-w-[230px] sm:mx-0 sm:w-[164px] print:w-[164px]">
              <div className="overflow-hidden rounded border-[1.5px] border-[#8A6410] bg-white/90">
                <div
                  className={`px-2 py-1 text-center ${
                    !isComment ? "border-b border-[#8A6410]" : ""
                  } ${
                    failed
                      ? "bg-[#FBEDED] text-danger"
                      : sheet.status === "pass"
                        ? "bg-[#111111] text-[#F2C230]"
                        : "bg-[#FDF9EC] text-[#6B4E0E]"
                  }`}
                >
                  <p
                    className={`text-[9px] font-bold leading-tight ${
                      failed
                        ? "text-danger/85"
                        : sheet.status === "pass"
                          ? "text-[#E3BC5C]"
                          : "text-[#6B4E0E]/85"
                    }`}
                  >
                    চূড়ান্ত ফলাফল
                  </p>
                  <p className="mt-0.5 text-[11.5px] font-extrabold leading-tight">{STATUS_BN[sheet.status]}</p>
                </div>

                {!isComment && (
                  <>
                    <p className="border-b border-[#8A6410] bg-[#F2DA94] px-1.5 py-0.5 text-center text-[9.5px] font-extrabold text-[#111111]">
                      মূল্যায়ন ও গ্রেড স্কেল
                    </p>
                    <table className="w-full border-collapse text-center text-[9.5px] leading-tight">
                      <thead>
                        <tr className="bg-[#FDF4D7] text-[#4A4535]">
                          <th className="border-b border-r border-[#D9C58F] px-1 py-0.5 font-bold">নম্বর (%)</th>
                          <th className="border-b border-r border-[#D9C58F] px-1 py-0.5 font-bold">গ্রেড</th>
                          <th className="border-b border-[#D9C58F] px-1 py-0.5 font-bold">জিপিএ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedScale.map((g, i, a) => (
                          <tr key={`${g.grade}-${g.minPercent}`} className="border-b border-[#EAD9A7] last:border-b-0">
                            <td className="border-r border-[#EAD9A7] px-1 py-[2px] font-medium">
                              {i === 0 ? `${bn(g.minPercent)}–${bn(100)}` : `${bn(g.minPercent)}–${bn(a[i - 1].minPercent - 1)}`}
                            </td>
                            <td className="border-r border-[#EAD9A7] px-1 py-[2px] font-bold">{g.grade}</td>
                            <td className="px-1 py-[2px]">{bn(g.gp.toFixed(2))}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
              </div>
            </aside>
          </div>

          {held ? (
            <p className="relative my-10 rounded-md border-2 border-[#C8961E] bg-[#FDF9EC]/95 p-8 text-center text-xl font-extrabold">
              {sheet.status === "withheld" ? "এই শিক্ষার্থীর ফলাফল স্থগিত রাখা হয়েছে।" : "এই শিক্ষার্থীর ফলাফল অসম্পূর্ণ।"}
              <span className="mt-2 block text-sm font-normal text-muted">বিস্তারিত জানতে বিদ্যালয়ের অফিসে যোগাযোগ করুন।</span>
            </p>
          ) : isComment ? (
            <section className="relative my-6 rounded-md border-2 border-[#C8961E] bg-[#FDF9EC]/95 p-5">
              <h2 className="text-base font-extrabold text-[#111111]">মূল্যায়ন ও অগ্রগতি (মন্তব্যভিত্তিক)</h2>
              <p className="mt-3 text-base">
                মূল্যায়ন স্তর: <strong className="rounded bg-[#111111] px-3 py-1 text-[#F2C230]">{sheet.commentLevel || "অংশগ্রহণকারী"}</strong>
              </p>
              {sheet.remarks && <p className="mt-3 whitespace-pre-line text-sm leading-6 text-[#2B2A25]"><b>শিক্ষকের মন্তব্য:</b> {sheet.remarks}</p>}
            </section>
          ) : (
            <>
              {isPartialIncomplete && (
                <p className="relative mt-2 rounded border border-[#C8961E] bg-[#FFF4CC] px-3 py-1.5 text-center text-[11px] font-bold text-[#6B4E0E]">
                  সতর্কতা: এটি আংশিক ফলাফল — নিচের এন্ট্রিকৃত বিষয়গুলোর নম্বর দেখানো হয়েছে (কিছু বিষয়ের নম্বর এখনো বাকি)।
                </p>
              )}

              {/* Mobile Subject-wise Marks Cards (no horizontal cutoff on narrow screens) */}
              <div className="relative mt-2.5 grid gap-2 sm:hidden print:hidden">
                {sheet.subjects.map((s, i) => {
                  const nopass = s.passed === false;
                  const singleTotalComp = s.components.length === 1 && s.components[0].kind === "total";
                  return (
                    <div key={`m-${s.name}-${i}`} className="overflow-hidden rounded border border-[#8A6410] bg-white/90">
                      <div className="flex items-start justify-between gap-2 border-b border-[#EAD9A7] bg-[#FDF9EC] px-2.5 py-1.5">
                        <div className="min-w-0">
                          <p className="text-[12px] font-extrabold text-[#111111]">
                            {bn(i + 1)}. {s.name}
                            {s.code ? <span className="ml-1 text-[10.5px] font-normal text-[#6B4E0E]">({bn(s.code)})</span> : null}
                            {s.isOptional ? <span className="ml-1.5 rounded bg-[#EFEAD9] px-1 py-0.5 text-[9.5px] font-bold text-[#6B4E0E]">ঐচ্ছিক</span> : null}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5 text-[10.5px]">
                          {s.grade && (
                            <span className={`font-extrabold ${nopass ? "text-danger" : "text-[#111111]"}`}>
                              {s.grade}
                              {s.gp != null ? ` (${bn(s.gp.toFixed(2))})` : ""}
                            </span>
                          )}
                          <span
                            className={`rounded px-1.5 py-0.5 font-bold ${
                              nopass
                                ? "bg-[#FBEDED] text-danger"
                                : s.passed
                                  ? "bg-[#111111] text-[#F2C230]"
                                  : "bg-[#EFEAD9] text-[#6B4E0E]"
                            }`}
                          >
                            {subjectStatusLabel(s)}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 py-1.5 text-[11px] text-[#4A4535]">
                        <span>
                          পূর্ণমান: <b className="text-[#111111]">{fmt(s.full)}</b>
                        </span>
                        {kinds.map((k) => {
                          const c = s.components.find((x) => x.kind === k);
                          if (!c) return null;
                          return (
                            <span key={k}>
                              {KIND[k] ?? k}:{" "}
                              <b className="text-[#111111]">
                                {c.absent ? "অনু." : c.marks == null ? "বাকি" : `${fmt(c.marks)} / ${fmt(c.full)}`}
                              </b>
                            </span>
                          );
                        })}
                        {kinds.length > 0 && singleTotalComp && (
                          <span>
                            একক নম্বর:{" "}
                            <b className="text-[#111111]">{s.absent ? "অনু." : s.missing ? "বাকি" : `${fmt(s.total)} / ${fmt(s.full)}`}</b>
                          </span>
                        )}
                        <span>
                          মোট প্রাপ্ত:{" "}
                          <b className="text-[#111111]">
                            {s.absent && (s.total === 0 || s.total == null)
                              ? "অনু."
                              : s.missing && s.total == null
                                ? "বাকি"
                                : s.full != null
                                  ? `${fmt(s.total)} / ${fmt(s.full)}`
                                  : fmt(s.total)}
                          </b>
                        </span>
                        {showHighest && (
                          <span>
                            সর্বোচ্চ: <b className="text-[#111111]">{s.highest == null ? "—" : fmt(s.highest)}</b>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div className="rounded border-[1.5px] border-[#8A6410] bg-[#F2DA94] px-2.5 py-2 text-[#111111]">
                  <div className="flex items-center justify-between border-b border-[#8A6410]/40 pb-1 text-[12px] font-extrabold">
                    <span>সর্বমোট</span>
                    <span className={failed ? "text-danger" : ""}>{sheet.status === "pass" ? "উত্তীর্ণ" : STATUS_BN[sheet.status]}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
                    <span>
                      মোট প্রাপ্ত: <b>{fmt(sheet.overall.totalMarks)}</b> / {fmt(sheet.overall.fullMarks)}
                    </span>
                    {kinds.map((k) => {
                      const agg = kindTotals.get(k);
                      if (!agg || agg.full <= 0) return null;
                      return (
                        <span key={k}>
                          {KIND[k] ?? k}: <b>{fmt(agg.got)}</b> / {fmt(agg.full)}
                        </span>
                      );
                    })}
                    <span>
                      গ্রেড: <b>{sheet.overall.grade ?? "—"}</b>
                    </span>
                    <span>
                      জিপিএ: <b>{sheet.overall.gpa == null ? "—" : bn(sheet.overall.gpa.toFixed(2))}</b>
                    </span>
                  </div>
                </div>
              </div>

              {/* Subject-wise Marks Table (Desktop & A4 PDF Print) */}
              <div className="relative mt-3 hidden overflow-x-auto sm:block print:block print:overflow-visible">
                <table className="w-full border-collapse bg-white/85 text-[12px]">
                  <thead>
                    <tr className="bg-[#111111] text-[#F2C230]">
                      <Th>ক্রম</Th>
                      <Th left>বিষয়</Th>
                      <Th>পূর্ণমান</Th>
                      {kinds.map((k) => <Th key={k}>{KIND[k] ?? k} (প্রাপ্ত / পূর্ণ)</Th>)}
                      <Th>মোট প্রাপ্ত</Th>
                      {showHighest && <Th>সর্বোচ্চ</Th>}
                      <Th>গ্রেড</Th>
                      <Th>বিষয়ের জিপিএ</Th>
                      <Th>অবস্থা</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {sheet.subjects.map((s, i) => {
                      const nopass = s.passed === false;
                      const singleTotalComp = s.components.length === 1 && s.components[0].kind === "total";
                      return (
                        <tr key={`${s.name}-${i}`} className={i % 2 ? "bg-[#FDF9EC]/90" : "bg-white/80"}>
                          <Td>{bn(i + 1)}</Td>
                          <Td left bold>
                            {s.name}
                            {s.code ? <span className="ml-1 text-[10.5px] font-normal text-[#6B4E0E]">({bn(s.code)})</span> : null}
                            {s.isOptional ? <span className="ml-1.5 rounded bg-[#EFEAD9] px-1 py-0.5 text-[9.5px] font-bold text-[#6B4E0E]">ঐচ্ছিক</span> : null}
                            {kinds.length > 0 && singleTotalComp && (
                              <span className="block text-[10px] font-normal text-[#6B4E0E]">
                                একক নম্বর: {s.absent ? "অনুপস্থিত" : s.missing ? "বাকি" : `${fmt(s.total)} / ${fmt(s.full)}`}
                              </span>
                            )}
                          </Td>
                          <Td>{fmt(s.full)}</Td>
                          {kinds.map((k) => {
                            const c = s.components.find((x) => x.kind === k);
                            if (!c) return <Td key={k}>—</Td>;
                            if (c.absent) return <Td key={k}>অনু. <span className="text-[10px] text-muted">/ {fmt(c.full)}</span></Td>;
                            if (c.marks == null) return <Td key={k}><span className="text-[10px] text-danger">বাকি</span> <span className="text-[10px] text-muted">/ {fmt(c.full)}</span></Td>;
                            return (
                              <Td key={k}>
                                <b>{fmt(c.marks)}</b> <span className="text-[10px] text-muted">/ {fmt(c.full)}</span>
                              </Td>
                            );
                          })}
                          <Td bold>
                            {s.absent && (s.total === 0 || s.total == null) ? (
                              "অনু."
                            ) : s.missing && s.total == null ? (
                              <span className="text-danger">বাকি</span>
                            ) : (
                              <>
                                {fmt(s.total)}
                                {s.full != null && <span className="ml-0.5 text-[10px] font-normal text-muted">/ {fmt(s.full)}</span>}
                              </>
                            )}
                          </Td>
                          {showHighest && <Td>{s.highest == null ? "—" : fmt(s.highest)}</Td>}
                          <Td bold danger={nopass}>{s.grade ?? "—"}</Td>
                          <Td>{s.gp == null ? "—" : bn(s.gp.toFixed(2))}</Td>
                          <Td danger={nopass}>{subjectStatusLabel(s)}</Td>
                        </tr>
                      );
                    })}
                    <tr className="bg-[#F2DA94] font-extrabold text-[#111111]">
                      <Td left colSpan={2}>সর্বমোট</Td>
                      <Td>{fmt(sheet.overall.fullMarks)}</Td>
                      {kinds.map((k) => {
                        const agg = kindTotals.get(k);
                        return (
                          <Td key={k}>
                            {agg && agg.full > 0 ? (
                              <>
                                {fmt(agg.got)} <span className="text-[10px] font-semibold">/ {fmt(agg.full)}</span>
                              </>
                            ) : (
                              "—"
                            )}
                          </Td>
                        );
                      })}
                      <Td>{fmt(sheet.overall.totalMarks)}</Td>
                      {showHighest && <Td />}
                      <Td>{sheet.overall.grade ?? "—"}</Td>
                      <Td>{sheet.overall.gpa == null ? "—" : bn(sheet.overall.gpa.toFixed(2))}</Td>
                      <Td danger={failed}>{sheet.status === "pass" ? "উত্তীর্ণ" : STATUS_BN[sheet.status]}</Td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Merit Summary Strip */}
              <section className={`relative mt-3 grid gap-px overflow-hidden rounded border-2 border-[#111111] bg-[#8A6410] text-center ${sheet.student.section ? "grid-cols-2 sm:grid-cols-5 print:grid-cols-5" : "grid-cols-2 sm:grid-cols-4 print:grid-cols-4"}`}>
                <Stat k="মোট নম্বর" v={`${fmt(sheet.overall.totalMarks)} / ${fmt(sheet.overall.fullMarks)}`} />
                <Stat k="শতকরা" v={sheet.overall.percent == null ? "—" : `${bn(sheet.overall.percent.toFixed(2))}%`} />
                <Stat
                  k="অর্জিত জিপিএ ও গ্রেড"
                  v={
                    sheet.overall.gpa == null
                      ? (sheet.overall.grade ?? "—")
                      : `${bn(sheet.overall.gpa.toFixed(2))}${sheet.overall.grade ? ` (${sheet.overall.grade})` : ""}`
                  }
                />
                <Stat
                  k="শ্রেণিতে অবস্থান"
                  v={sheet.classPosition == null ? "—" : sheet.classTotalStudents ? `${bn(sheet.classPosition)} / ${bn(sheet.classTotalStudents)}` : bn(sheet.classPosition)}
                />
                {sheet.student.section && <Stat spanFullMobile k="শাখায় অবস্থান" v={bn(sheet.sectionPosition)} />}
              </section>

              {sheet.remarks && (
                <p className="relative mt-2.5 rounded border border-[#C8961E] bg-[#FDF9EC]/90 px-3 py-1.5 text-[11.5px]">
                  <strong className="text-[#4A4535]">শ্রেণি শিক্ষকের মন্তব্য:</strong> {sheet.remarks}
                </p>
              )}
            </>
          )}

          {/* Footer: Verification + Signatures + QR Code */}
          <footer className="relative mt-5 flex flex-col items-center gap-4 border-t border-[#D9C58F] pt-3 sm:mt-6 sm:flex-row sm:items-end sm:justify-between print:mt-6 print:flex-row print:items-end print:justify-between">
            <div className="w-full text-center text-[10.5px] leading-relaxed text-[#4A4535] sm:w-44 sm:text-left print:w-44 print:text-left">
              <p>প্রকাশের তারিখ: <b className="text-[#111111]">{date(sheet.publishedAt)}</b></p>
              <p>যাচাই কোড: <span className="font-mono font-bold text-[#111111]">{sheet.token.slice(0, 10)}</span></p>
              <p className="mt-0.5">QR স্ক্যান করে অনলাইনে সত্যতা যাচাই করুন।</p>
            </div>

            <div className="flex w-full justify-around gap-3 text-center text-[11px] font-bold sm:flex-1 print:flex-1">
              <div className="flex w-32 flex-col items-center sm:w-36 print:w-36">
                {cfg.classTeacherSignatureUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cfg.classTeacherSignatureUrl} alt="" className="mb-1 h-9 max-w-28 object-contain" />
                )}
                <p className="w-28 border-t border-[#111111] pt-1 sm:w-32 print:w-32">{cfg.classTeacherSignatureLabel || "শ্রেণি শিক্ষক"}</p>
              </div>
              <div className="flex w-32 flex-col items-center sm:w-36 print:w-36">
                {cfg.headSignatureUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cfg.headSignatureUrl} alt="" className="mb-1 h-9 max-w-28 object-contain" />
                )}
                <p className="w-28 border-t border-[#111111] pt-1 sm:w-32 print:w-32">{cfg.headSignatureLabel || "প্রধান শিক্ষক"}</p>
              </div>
            </div>

            <div className="shrink-0 rounded border border-[#C8961E] bg-white p-1" role="img" aria-label="Verification QR code" dangerouslySetInnerHTML={{ __html: qr }} />
          </footer>
        </div>
      </div>
    </article>
  );
}

function subjectStatusLabel(s: Marksheet["subjects"][number]) {
  if (s.absent && (s.total === 0 || s.total == null)) return "অনুপস্থিত";
  if (s.missing && s.passed == null) return "বাকি";
  if (s.passed == null) return "—";
  return s.passed ? "উত্তীর্ণ" : "অনুত্তীর্ণ";
}

const InfoRow = ({ a, b }: { a: [string, string]; b: [string, string] }) => (
  <tr>
    <td className="w-[21%] border border-[#8A6410] bg-[#FDF9EC]/90 px-1 py-1 text-[#4A4535] sm:w-[20%] sm:whitespace-nowrap sm:px-1.5 print:w-[20%] print:whitespace-nowrap print:px-1.5">{a[0]}</td>
    <td className="w-[29%] break-words border border-[#8A6410] bg-white/80 px-1.5 py-1 font-bold sm:w-[30%] sm:px-2 print:w-[30%] print:px-2">{a[1]}</td>
    <td className="w-[21%] border border-[#8A6410] bg-[#FDF9EC]/90 px-1 py-1 text-[#4A4535] sm:w-[20%] sm:whitespace-nowrap sm:px-1.5 print:w-[20%] print:whitespace-nowrap print:px-1.5">{b[0]}</td>
    <td className="w-[29%] break-words border border-[#8A6410] bg-white/80 px-1.5 py-1 font-bold sm:w-[30%] sm:px-2 print:w-[30%] print:px-2">{b[1]}</td>
  </tr>
);
const Th = ({ children, left }: { children?: React.ReactNode; left?: boolean }) => (
  <th className={`border border-[#8A6410] px-1.5 py-1 font-bold ${left ? "text-left" : "text-center"}`}>{children}</th>
);
const Td = ({ children, left, bold, danger, colSpan }: { children?: React.ReactNode; left?: boolean; bold?: boolean; danger?: boolean; colSpan?: number }) => (
  <td colSpan={colSpan} className={`border border-[#8A6410] px-1.5 py-1 ${left ? "text-left" : "text-center"} ${bold ? "font-bold" : ""} ${danger ? "font-bold text-danger" : ""}`}>
    {children}
  </td>
);
const Stat = ({ k, v, spanFullMobile }: { k: string; v: string; spanFullMobile?: boolean }) => (
  <div className={`bg-[#FDF9EC] px-1.5 py-1.5 ${spanFullMobile ? "col-span-2 sm:col-span-1 print:col-span-1" : ""}`}>
    <p className="text-[10.5px] text-[#4A4535]">{k}</p>
    <p className="mt-0.5 text-[13.5px] font-extrabold text-[#111111] sm:text-[14px] print:text-[14px]">{v}</p>
  </div>
);
