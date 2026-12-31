export type PassMode = "total" | "per_component";

export interface GradeScaleItem {
  /** Inclusive lower bound, in percent (e.g. 80). */
  minPercent: number;
  grade: string;
  gp: number;
  /** True for the failing band (F). Never assigned to a passed subject. */
  isFail?: boolean;
}

export interface ComponentInput {
  key: string;
  full: number;
  /** null = not entered (missing). */
  marks: number | null;
  absent?: boolean;
  /** Overrides the subject pass percent for this component (per_component mode). */
  passPercent?: number;
}

export interface SubjectInput {
  id: string;
  components: ComponentInput[];
  passPercent: number;
  passMode: PassMode;
  /** Optional / 4th subject. */
  optional?: boolean;
}

export interface SubjectResult {
  id: string;
  optional: boolean;
  total: number;
  full: number;
  percent: number;
  passed: boolean;
  grade: string | null;
  gp: number | null;
  absent: boolean;
  missing: boolean;
}

export type ResultStatus = "pass" | "fail" | "incomplete" | "withheld";

export interface OverallResult {
  totalMarks: number;
  fullMarks: number;
  percent: number;
  gpa: number | null;
  grade: string | null;
  status: ResultStatus;
}

export interface OverallOptions {
  mode: "gpa" | "marks";
  /** Add (optional GP - 2.00) to the total GP. Default true. */
  fourthSubjectEnabled?: boolean;
  fourthSubjectThreshold?: number;
  maxGpa?: number;
}

export type TieBreaker = "total" | "gpa" | "roll";

export interface RankInput {
  id: string;
  status: ResultStatus;
  totalMarks: number;
  gpa: number | null;
  roll: number;
}

export interface RankOutput {
  id: string;
  /** null when the student is not ranked (fail/incomplete/withheld). */
  position: number | null;
}

export const DEFAULT_GRADE_SCALE: GradeScaleItem[] = [
  { minPercent: 80, grade: "A+", gp: 5 },
  { minPercent: 70, grade: "A", gp: 4 },
  { minPercent: 60, grade: "A-", gp: 3.5 },
  { minPercent: 50, grade: "B", gp: 3 },
  { minPercent: 40, grade: "C", gp: 2 },
  { minPercent: 33, grade: "D", gp: 1 },
  { minPercent: 0, grade: "F", gp: 0, isFail: true },
];
