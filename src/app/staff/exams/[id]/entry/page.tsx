export const instant = false;

import Link from "next/link";
import { notFound } from "next/navigation";
import { Meter, StatusPill } from "@/components/result-ui";
import { ActionForm } from "@/components/action-form";
import { ADMIN_ROLES, requireRole, STAFF_ROLES } from "@/lib/auth/session";
import { allowedSubjects, loadContext } from "@/lib/services/marks";
import { examProgress } from "@/lib/services/workflow";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { submitSubjectAction } from "../../../actions";
import { UploadPanel } from "./upload-panel";


export default async function EntryPage({ params }: PageProps<"/staff/exams/[id]/entry">) {
  const s = await requireRole(STAFF_ROLES);
  const admin = ADMIN_ROLES.includes(s.role);
  const { id } = await params;
  const db = supabaseAdmin();
  const { data: exam } = await db.from("exams").select("id, name, name_bn, status").eq("id", id).maybeSingle();
  if (!exam) notFound();
  if (!admin && exam.status !== "mark_collection") {
    return (
      <main className="max-w-2xl">
        <Link href="/staff/exams" className="text-sm underline">← পরীক্ষা তালিকা</Link>
        <h1 className="mt-1 text-xl font-bold">{exam.name_bn || exam.name}</h1>
        <p className="mt-3">এই পরীক্ষায় এখন নম্বর সংগ্রহ চলছে না।</p>
      </main>
    );
  }

  const progress = await examProgress(db, id);
  const bySection = new Map<string, typeof progress>();
  for (const p of progress) bySection.set(p.sectionId, [...(bySection.get(p.sectionId) ?? []), p]);

  const sections = await Promise.all(
    [...bySection.entries()].map(async ([sectionId, rows]) => {
      const allowed = await allowedSubjects(db, { userId: s.userId, role: s.role, classId: rows[0].classId, sectionId });
      const mine = allowed ? rows.filter((r) => allowed.includes(r.subjectId)) : rows;
      const ctx = mine.length ? await loadContext(db, id, sectionId, []) : null;
      return { sectionId, rows: mine, label: `${rows[0].className} · ${rows[0].sectionName}`, className: ctx?.className ?? rows[0].className };
    }),
  );

  return (
    <main className="grid max-w-4xl gap-8">
      <div>
        <Link href="/staff/exams" className="text-sm underline">← পরীক্ষা তালিকা</Link>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-bold">নম্বর এন্ট্রি · {exam.name_bn || exam.name}</h1>
          <Link href={`/staff/exams/${id}/grid`} className="rounded-lg bg-[#111111] px-4 py-2 text-sm font-bold text-[#F2C230] hover:bg-[#2B2A25]">
            Excel ছাড়া অনলাইন টেবিলে নম্বর দিন →
          </Link>
        </div>
      </div>
      {sections.every((x) => x.rows.length === 0) && <p>আপনাকে এই পরীক্ষার কোনো বিষয়ের দায়িত্ব দেওয়া হয়নি।</p>}
      {sections.filter((x) => x.rows.length).map((sec) => (
        <section key={sec.sectionId} className="grid gap-4 rounded-2xl border border-[#D9B25A] bg-[linear-gradient(160deg,#FDF9EC_0%,#F6E9C3_100%)] p-5 shadow-sm">
          <h2 className="text-lg font-extrabold">{sec.label}</h2>
          <table className="w-full border-collapse text-sm">
            <thead><tr>{["বিষয়", "অবস্থা", "এন্ট্রি", "নম্বর নেই", "ফাইল", ""].map((h) => <th key={h} className="border border-line p-2 text-left">{h}</th>)}</tr></thead>
            <tbody>
              {sec.rows.map((r) => (
                <tr key={r.subjectId}>
                  <td className="border border-line p-2">{r.subjectName}</td>
                  <td className="border border-line p-2"><StatusPill status={r.status} /></td>
                  <td className="border border-line p-2"><Meter done={r.entered} total={r.expected} /></td>
                  <td className="border border-line p-2">{r.confirmedMissing || "—"}</td>
                  <td className="border border-line p-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Link className="font-bold text-[#6B4E0E] underline" href={`/staff/exams/${id}/grid?section=${sec.sectionId}&subject=${r.subjectId}`}>অনলাইন টেবিল</Link>
                      <span className="text-[#8A7D56]">·</span>
                      <a className="underline" href={`/staff/exams/${id}/template?section=${sec.sectionId}&subjects=${r.subjectId}&format=xlsx`}>Excel (.xlsx)</a>
                      <a className="underline" href={`/staff/exams/${id}/template?section=${sec.sectionId}&subjects=${r.subjectId}&format=csv`}>CSV</a>
                      <a className="underline" href={`/staff/exams/${id}/template?section=${sec.sectionId}&subjects=${r.subjectId}&format=tsv`}>TSV</a>
                    </div>
                  </td>
                  <td className="border border-line p-2">
                    {(r.status === "pending" || r.status === "draft") && r.entered > 0 && (
                      <ActionForm action={submitSubjectAction} submit="জমা দিন" className="grid gap-1">
                        <input type="hidden" name="examId" value={id} />
                        <input type="hidden" name="sectionId" value={sec.sectionId} />
                        <input type="hidden" name="subjectId" value={r.subjectId} />
                      </ActionForm>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">সব বিষয়ের একটি ফাইল নামান:</span>
            <a className="underline" href={`/staff/exams/${id}/template?section=${sec.sectionId}&format=xlsx`}>Excel (.xlsx)</a>
            <span>·</span>
            <a className="underline" href={`/staff/exams/${id}/template?section=${sec.sectionId}&format=csv`}>CSV (.csv)</a>
            <span>·</span>
            <a className="underline" href={`/staff/exams/${id}/template?section=${sec.sectionId}&format=tsv`}>TSV (.tsv)</a>
            <span className="text-xs text-[#6B5A2C]">(পাসওয়ার্ড ছাড়াই সরাসরি এডিটযোগ্য)</span>
          </div>
          <UploadPanel examId={id} sectionId={sec.sectionId} className={sec.className} />
        </section>
      ))}
    </main>
  );
}
