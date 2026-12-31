"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { inputCls } from "@/components/action-form";

interface AllowedItem {
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  subjectId: string;
  subjectName: string;
}

export function GridCascadingSelector({
  examId,
  mode,
  pickedClassId,
  pickedSectionId,
  pickedSubjectId,
  items,
}: {
  examId: string;
  mode: "matrix" | "single";
  pickedClassId: string;
  pickedSectionId: string;
  pickedSubjectId?: string;
  items: AllowedItem[];
}) {
  const router = useRouter();
  const [classId, setClassId] = useState(pickedClassId);
  const classSections = [...new Map(items.filter((x) => x.classId === classId).map((x) => [x.sectionId, x.sectionName])).entries()];
  const [sectionId, setSectionId] = useState(pickedSectionId);
  const effectiveSectionId = classSections.some(([id]) => id === sectionId) ? sectionId : classSections[0]?.[0] ?? "";
  const sectionSubjects = items.filter((x) => x.sectionId === effectiveSectionId);
  const [subjectId, setSubjectId] = useState(pickedSubjectId ?? "");
  const effectiveSubjectId = sectionSubjects.some((x) => x.subjectId === subjectId) ? subjectId : sectionSubjects[0]?.subjectId ?? "";

  const uniqueClasses = [...new Map(items.map((x) => [x.classId, x.className])).entries()];

  function go(nextSection: string, nextSubject?: string) {
    const qs = new URLSearchParams({ section: nextSection, mode });
    if (mode === "single" && nextSubject) qs.set("subject", nextSubject);
    router.push(`/staff/exams/${examId}/grid?${qs.toString()}`);
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm font-bold">
        শ্রেণি (Class)
        <select
          value={classId}
          onChange={(e) => {
            const nextCls = e.target.value;
            setClassId(nextCls);
            const firstSec = items.find((x) => x.classId === nextCls)?.sectionId ?? "";
            setSectionId(firstSec);
            const firstSub = items.find((x) => x.sectionId === firstSec)?.subjectId;
            if (firstSec) go(firstSec, firstSub);
          }}
          className={inputCls}
        >
          {uniqueClasses.map(([cid, nm]) => (
            <option key={cid} value={cid}>{nm}</option>
          ))}
        </select>
      </label>

      <label className="text-sm font-bold">
        শাখা (Section)
        <select
          value={effectiveSectionId}
          onChange={(e) => {
            const nextSec = e.target.value;
            setSectionId(nextSec);
            const firstSub = items.find((x) => x.sectionId === nextSec)?.subjectId;
            go(nextSec, firstSub);
          }}
          className={inputCls}
        >
          {classSections.map(([sid, nm]) => (
            <option key={sid} value={sid}>শাখা {nm}</option>
          ))}
        </select>
      </label>

      {mode === "single" && (
        <label className="text-sm font-bold">
          বিষয়
          <select
            value={effectiveSubjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              go(effectiveSectionId, e.target.value);
            }}
            className={inputCls}
          >
            {sectionSubjects.map((x) => (
              <option key={x.subjectId} value={x.subjectId}>{x.subjectName}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
