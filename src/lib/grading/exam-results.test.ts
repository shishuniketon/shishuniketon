import { describe, expect, it } from "vitest";
import { computeExam, type ExamSubjectConfig, type StoredMark } from "./exam-results";
import { DEFAULT_GRADE_SCALE } from "./types";

// 20-mark exam @ 40% and 100-mark exam @ 33% must both compute correctly (Appendix A).
const subjects: ExamSubjectConfig[] = [
  { subjectId: "math", optional: false, passPercent: 40, passMode: "total", components: [{ componentId: "m", key: "total", full: 20 }] },
  { subjectId: "eng", optional: false, passPercent: 33, passMode: "total", components: [{ componentId: "e", key: "total", full: 100 }] },
];
const students = [
  { enrollmentId: "a", roll: 1, sectionId: "A" },
  { enrollmentId: "b", roll: 2, sectionId: "A" },
  { enrollmentId: "c", roll: 3, sectionId: "B" },
  { enrollmentId: "d", roll: 4, sectionId: "B" },
];
const mk = (enrollmentId: string, subjectId: string, componentId: string, marks: number | null, status: StoredMark["status"] = "value"): StoredMark => ({
  enrollmentId, subjectId, componentId, marks, status,
});

describe("computeExam", () => {
  const marks = [
    mk("a", "math", "m", 18), mk("a", "eng", "e", 90), // A+ / A+ -> 5.00
    mk("b", "math", "m", 7.5), mk("b", "eng", "e", 90), // 37.5% < 40% -> fail
    mk("c", "math", "m", 8), mk("c", "eng", "e", 33), // 40% (C) / 33% (D) -> 1.5
    // d: english never entered
    mk("d", "math", "m", 15),
  ];
  const out = computeExam({ subjects, students, marks, scale: DEFAULT_GRADE_SCALE, options: { mode: "gpa" } });
  const get = (id: string) => out.find((o) => o.enrollmentId === id)!;

  it("applies per-exam pass marks on different full marks", () => {
    expect(get("a").overall).toMatchObject({ status: "pass", gpa: 5 });
    expect(get("b").overall).toMatchObject({ status: "fail", gpa: 0 });
    expect(get("c").overall).toMatchObject({ status: "pass", gpa: 1.5 });
  });

  it("marks a student with an unentered subject incomplete", () => {
    expect(get("d").overall.status).toBe("incomplete");
    expect(get("d").classPosition).toBeNull();
  });

  it("ranks within class and within section", () => {
    expect(get("a").classPosition).toBe(1);
    expect(get("c").classPosition).toBe(2);
    expect(get("c").sectionPosition).toBe(1);
    expect(get("b").classPosition).toBeNull();
  });

  it("treats absent as zero and still marks incomplete only when missing", () => {
    const r = computeExam({
      subjects, students: [students[0]],
      marks: [mk("a", "math", "m", null, "absent"), mk("a", "eng", "e", 80)],
      scale: DEFAULT_GRADE_SCALE, options: { mode: "gpa" },
    });
    expect(r[0].subjects[0].absent).toBe(true);
    expect(r[0].overall.status).toBe("fail");
  });

  it("confirmed-missing marks give an incomplete result", () => {
    const r = computeExam({
      subjects, students: [students[0]],
      marks: [mk("a", "math", "m", null, "missing_confirmed"), mk("a", "eng", "e", 80)],
      scale: DEFAULT_GRADE_SCALE, options: { mode: "gpa" },
    });
    expect(r[0].overall.status).toBe("incomplete");
  });

  it("withheld students are not ranked", () => {
    const r = computeExam({
      subjects, students: [students[0]],
      marks: [mk("a", "math", "m", 18), mk("a", "eng", "e", 90)],
      scale: DEFAULT_GRADE_SCALE, options: { mode: "gpa" }, withheld: new Set(["a"]),
    });
    expect(r[0].overall.status).toBe("withheld");
    expect(r[0].classPosition).toBeNull();
  });
});
