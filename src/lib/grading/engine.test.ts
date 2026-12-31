import { describe, expect, it } from "vitest";
import { computeResult, computeSubject, rank, weightedPercent } from "./engine";
import type { SubjectInput } from "./types";

const single = (
  marks: number | null,
  full: number,
  passPercent: number,
  extra: Partial<SubjectInput> = {},
): SubjectInput => ({
  id: "s",
  passPercent,
  passMode: "total",
  components: [{ key: "total", full, marks }],
  ...extra,
});

describe("computeSubject", () => {
  it.each([
    // marks, full, pass%, passed, grade, gp
    [33, 100, 33, true, "D", 1],
    [32, 100, 33, false, "F", 0],
    [39, 100, 40, false, "F", 0], // pass rule overrides the D band
    [40, 100, 40, true, "C", 2],
    [8, 20, 40, true, "C", 2], // 40% of 20
    [7.9, 20, 40, false, "F", 0],
    [79.99, 100, 33, true, "A", 4], // boundary: no rounding
    [80, 100, 33, true, "A+", 5],
    [69.99, 100, 33, true, "A-", 3.5],
    [0, 100, 0, true, "D", 1], // pass 0% falls to lowest passing band
  ])("%s/%s @ %s%%", (marks, full, pass, passed, grade, gp) => {
    const r = computeSubject(single(marks, full, pass));
    expect(r.passed).toBe(passed);
    expect(r.grade).toBe(grade);
    expect(r.gp).toBe(gp);
  });

  it("handles decimal marks without float error", () => {
    // 0.1 + 0.2 style drift: 26.4 + 6.6 = 33 exactly
    const r = computeSubject({
      id: "s",
      passPercent: 33,
      passMode: "total",
      components: [
        { key: "mcq", full: 40, marks: 26.4 },
        { key: "cq", full: 60, marks: 6.6 },
      ],
    });
    expect(r.total).toBe(33);
    expect(r.passed).toBe(true);
  });

  it("fails on a single component in per_component mode", () => {
    const r = computeSubject({
      id: "s",
      passPercent: 33,
      passMode: "per_component",
      components: [
        { key: "mcq", full: 30, marks: 30 },
        { key: "cq", full: 70, marks: 20 }, // 28.5% < 33%
      ],
    });
    expect(r.percent).toBe(50);
    expect(r.passed).toBe(false);
    expect(r.gp).toBe(0);
  });

  it("allows component-level pass override", () => {
    const r = computeSubject({
      id: "s",
      passPercent: 33,
      passMode: "per_component",
      components: [
        { key: "mcq", full: 30, marks: 5, passPercent: 10 },
        { key: "cq", full: 70, marks: 40 },
      ],
    });
    expect(r.passed).toBe(true);
  });

  it("counts absent as zero and flags it", () => {
    const r = computeSubject({
      id: "s",
      passPercent: 33,
      passMode: "total",
      components: [
        { key: "mcq", full: 30, marks: null, absent: true },
        { key: "cq", full: 70, marks: 70 },
      ],
    });
    expect(r.absent).toBe(true);
    expect(r.total).toBe(70);
  });

  it("flags missing marks and gives no grade", () => {
    const r = computeSubject(single(null, 100, 33));
    expect(r.missing).toBe(true);
    expect(r.grade).toBeNull();
    expect(r.gp).toBeNull();
  });

  it("respects a custom grade scale", () => {
    const scale = [
      { minPercent: 50, grade: "P", gp: 1 },
      { minPercent: 0, grade: "X", gp: 0, isFail: true },
    ];
    expect(computeSubject(single(60, 100, 50), scale).grade).toBe("P");
    expect(computeSubject(single(49, 100, 50), scale).grade).toBe("X");
  });
});

const sub = (id: string, marks: number | null, optional = false) =>
  computeSubject(single(marks, 100, 33, { id, optional }));

describe("computeResult", () => {
  it("averages GPs of compulsory subjects", () => {
    const r = computeResult([sub("a", 85), sub("b", 75), sub("c", 65), sub("d", 55)], {
      mode: "gpa",
    });
    expect(r.status).toBe("pass");
    expect(r.gpa).toBe(3.88); // (5+4+3.5+3)/4 = 3.875 -> 3.88
    expect(r.totalMarks).toBe(280);
  });

  it("fails overall with GPA 0 if a compulsory subject fails", () => {
    const r = computeResult([sub("a", 90), sub("b", 20)], { mode: "gpa" });
    expect(r.status).toBe("fail");
    expect(r.gpa).toBe(0);
    expect(r.grade).toBe("F");
  });

  it("adds 4th-subject points above 2.00 and caps at 5.00", () => {
    const base = [sub("a", 85), sub("b", 85)];
    const withOpt = computeResult([...base, sub("o", 85, true)], { mode: "gpa" });
    expect(withOpt.gpa).toBe(5); // (10+3)/2 = 6.5 capped
    const mid = computeResult([sub("a", 75), sub("b", 75), sub("o", 75, true)], { mode: "gpa" });
    expect(mid.gpa).toBe(5); // (8+2)/2 = 5
    const small = computeResult([sub("a", 65), sub("b", 65), sub("o", 65, true)], { mode: "gpa" });
    expect(small.gpa).toBe(4.25); // (7+1.5)/2
  });

  it("ignores 4th subject when disabled, failed, or at/below 2.00", () => {
    const off = computeResult([sub("a", 65), sub("o", 85, true)], {
      mode: "gpa",
      fourthSubjectEnabled: false,
    });
    expect(off.gpa).toBe(3.5);
    const failed = computeResult([sub("a", 65), sub("o", 10, true)], { mode: "gpa" });
    expect(failed.gpa).toBe(3.5);
    expect(failed.status).toBe("pass");
    const low = computeResult([sub("a", 65), sub("o", 45, true)], { mode: "gpa" });
    expect(low.gpa).toBe(3.5);
  });

  it("is incomplete when a compulsory mark is missing", () => {
    const r = computeResult([sub("a", 90), sub("b", null)], { mode: "gpa" });
    expect(r.status).toBe("incomplete");
    expect(r.gpa).toBeNull();
  });

  it("ignores a missing optional subject", () => {
    const r = computeResult([sub("a", 65), sub("o", null, true)], { mode: "gpa" });
    expect(r.status).toBe("pass");
    expect(r.gpa).toBe(3.5);
  });

  it("marks-only mode returns totals and pass/fail", () => {
    const r = computeResult([sub("a", 50), sub("b", 60)], { mode: "marks" });
    expect(r.status).toBe("pass");
    expect(r.gpa).toBeNull();
    expect(r.percent).toBe(55);
    expect(computeResult([sub("a", 50), sub("b", 10)], { mode: "marks" }).status).toBe("fail");
  });
});

describe("rank", () => {
  const r = (id: string, status: "pass" | "fail" | "incomplete", totalMarks: number, gpa: number, roll: number) => ({
    id, status, totalMarks, gpa, roll,
  });

  it("orders passed students by total, then gpa, then roll", () => {
    const out = rank([
      r("a", "pass", 400, 4, 3),
      r("b", "pass", 450, 4, 2),
      r("c", "pass", 400, 4.5, 1),
      r("d", "fail", 500, 0, 4),
      r("e", "incomplete", 300, 0, 5),
    ]);
    const pos = Object.fromEntries(out.map((o) => [o.id, o.position]));
    expect(pos).toEqual({ b: 1, c: 2, a: 3, d: null, e: null });
  });

  it("uses roll number when everything else ties", () => {
    const out = rank([r("a", "pass", 400, 4, 9), r("b", "pass", 400, 4, 2)]);
    expect(out.find((o) => o.id === "b")!.position).toBe(1);
    expect(out.find((o) => o.id === "a")!.position).toBe(2);
  });

  it("shares a position when the roll tie-breaker is disabled", () => {
    const out = rank([r("a", "pass", 400, 4, 9), r("b", "pass", 400, 4, 2), r("c", "pass", 300, 3, 1)], [
      "total",
      "gpa",
    ]);
    expect(out.map((o) => o.position)).toEqual([1, 1, 3]);
  });
});

describe("weightedPercent", () => {
  it("applies exam weights", () => {
    expect(weightedPercent([{ percent: 80, weight: 40 }, { percent: 60, weight: 60 }])).toBe(68);
  });
  it("returns 0 with no weights", () => {
    expect(weightedPercent([])).toBe(0);
  });
});
