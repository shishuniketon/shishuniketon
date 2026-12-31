import {
  DEFAULT_GRADE_SCALE,
  type GradeScaleItem,
  type OverallOptions,
  type OverallResult,
  type RankInput,
  type RankOutput,
  type SubjectInput,
  type SubjectResult,
  type TieBreaker,
} from "./types";

/**
 * All arithmetic is done on integers (marks and percents scaled by 100) so
 * boundary checks like 79.99 vs 80 never suffer floating point error.
 */
const S = 100;
const toInt = (n: number) => Math.round(n * S);
const fromInt = (n: number) => n / S;

/** percent of total/full as a display number (not used for comparisons). */
const pct = (total: number, full: number) =>
  full === 0 ? 0 : Math.round((total / full) * 100 * 1e6) / 1e6;

/** total/full*100 >= p, evaluated exactly using scaled integers. */
function meetsPercent(totalInt: number, fullInt: number, percent: number): boolean {
  if (fullInt === 0) return false;
  // totalInt/fullInt*100 >= percent  <=>  totalInt*100*S >= toInt(percent)*fullInt
  return totalInt * 100 * S >= toInt(percent) * fullInt;
}

function sortedScale(scale: GradeScaleItem[]) {
  return [...scale].sort((a, b) => b.minPercent - a.minPercent);
}

function lookupBand(totalInt: number, fullInt: number, scale: GradeScaleItem[]): GradeScaleItem {
  const sorted = sortedScale(scale);
  const passing = sorted.filter((i) => !i.isFail);
  const lowestPassing = passing[passing.length - 1];
  for (const item of passing) {
    if (meetsPercent(totalInt, fullInt, item.minPercent)) return item;
  }
  // Passed by the school's pass rule but below the lowest band: use lowest passing band.
  return lowestPassing;
}

export function computeSubject(
  input: SubjectInput,
  scale: GradeScaleItem[] = DEFAULT_GRADE_SCALE,
): SubjectResult {
  let totalInt = 0;
  let fullInt = 0;
  let absent = false;
  let missing = false;
  let componentsPass = true;

  for (const c of input.components) {
    const cFull = toInt(c.full);
    fullInt += cFull;
    let cMarks = 0;
    if (c.absent) {
      absent = true;
    } else if (c.marks === null) {
      missing = true;
    } else {
      cMarks = toInt(c.marks);
    }
    totalInt += cMarks;
    if (input.passMode === "per_component") {
      const need = c.passPercent ?? input.passPercent;
      if (!meetsPercent(cMarks, cFull, need)) componentsPass = false;
    }
  }

  const base = {
    id: input.id,
    optional: !!input.optional,
    total: fromInt(totalInt),
    full: fromInt(fullInt),
    percent: pct(totalInt, fullInt),
    absent,
    missing,
  };

  if (missing) {
    return { ...base, passed: false, grade: null, gp: null };
  }

  const passed = meetsPercent(totalInt, fullInt, input.passPercent) && componentsPass;
  if (!passed) {
    const fail = scale.find((i) => i.isFail);
    return { ...base, passed: false, grade: fail?.grade ?? "F", gp: 0 };
  }
  const band = lookupBand(totalInt, fullInt, scale);
  return { ...base, passed: true, grade: band.grade, gp: band.gp };
}

export function computeResult(
  subjects: SubjectResult[],
  options: OverallOptions,
  scale: GradeScaleItem[] = DEFAULT_GRADE_SCALE,
): OverallResult {
  const compulsory = subjects.filter((s) => !s.optional);
  const optional = subjects.filter((s) => s.optional);

  const totalInt = subjects.reduce((a, s) => a + toInt(s.total), 0);
  const fullInt = subjects.reduce((a, s) => a + toInt(s.full), 0);
  const common = {
    totalMarks: fromInt(totalInt),
    fullMarks: fromInt(fullInt),
    percent: pct(totalInt, fullInt),
  };

  if (compulsory.some((s) => s.missing)) {
    return { ...common, gpa: null, grade: null, status: "incomplete" };
  }

  const allPassed = compulsory.every((s) => s.passed);

  if (options.mode === "marks") {
    return { ...common, gpa: null, grade: null, status: allPassed ? "pass" : "fail" };
  }

  const failGrade = scale.find((i) => i.isFail)?.grade ?? "F";
  if (!allPassed || compulsory.length === 0) {
    return { ...common, gpa: 0, grade: failGrade, status: "fail" };
  }

  // GP arithmetic in hundredths to avoid float drift.
  const sumGp = compulsory.reduce((a, s) => a + toInt(s.gp ?? 0), 0);
  let bonus = 0;
  if (options.fourthSubjectEnabled !== false) {
    const threshold = toInt(options.fourthSubjectThreshold ?? 2);
    for (const o of optional) {
      if (o.missing || !o.passed) continue;
      bonus = Math.max(bonus, Math.max(0, toInt(o.gp ?? 0) - threshold));
    }
  }
  const maxGpa = options.maxGpa ?? 5;
  const gpa = Math.min(maxGpa, fromInt(Math.round((sumGp + bonus) / compulsory.length)));

  const byGp = [...scale].sort((a, b) => b.gp - a.gp);
  const grade = (byGp.find((i) => !i.isFail && i.gp <= gpa) ?? byGp[byGp.length - 1]).grade;
  return { ...common, gpa, grade, status: "pass" };
}

export function rank(
  results: RankInput[],
  tieBreakers: TieBreaker[] = ["total", "gpa", "roll"],
): RankOutput[] {
  const eligible = results.filter((r) => r.status === "pass");

  const cmp = (a: RankInput, b: RankInput) => {
    for (const t of tieBreakers) {
      let d = 0;
      if (t === "total") d = toInt(b.totalMarks) - toInt(a.totalMarks);
      else if (t === "gpa") d = toInt(b.gpa ?? 0) - toInt(a.gpa ?? 0);
      else d = a.roll - b.roll;
      if (d !== 0) return d;
    }
    return 0;
  };

  const sorted = [...eligible].sort(cmp);
  const positions = new Map<string, number>();
  sorted.forEach((r, i) => {
    const prev = sorted[i - 1];
    positions.set(r.id, prev && cmp(prev, r) === 0 ? positions.get(prev.id)! : i + 1);
  });

  return results.map((r) => ({ id: r.id, position: positions.get(r.id) ?? null }));
}

/** Weighted final percent across exams. Weights are normalised by their sum. */
export function weightedPercent(items: { percent: number; weight: number }[]): number {
  const wTotal = items.reduce((a, i) => a + toInt(i.weight), 0);
  if (wTotal === 0) return 0;
  const sum = items.reduce((a, i) => a + toInt(i.percent) * toInt(i.weight), 0);
  return sum / wTotal / S;
}
