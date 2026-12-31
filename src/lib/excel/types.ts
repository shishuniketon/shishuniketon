export interface RosterRow {
  enrollmentId: string;
  roll: number;
  studentCode: string;
  name: string;
  section: string;
}

export interface TemplateComponent {
  subjectId: string;
  subjectName: string;
  componentId: string;
  kind: string; // mcq | cq | practical | viva | total
  full: number;
}

/** Existing marks used to pre-fill a re-downloaded template. */
export interface ExistingMark {
  enrollmentId: string;
  componentId: string;
  marks: number | null;
  absent?: boolean;
}

export interface TemplateInput {
  title: string;
  examId: string;
  classId: string;
  sectionId: string | null;
  version: number;
  allowDecimal: boolean;
  roster: RosterRow[];
  components: TemplateComponent[];
  existing?: ExistingMark[];
  generatedAt?: Date;
}

export interface TemplateMeta {
  templateId: string;
  examId: string;
  classId: string;
  sectionId: string | null;
  version: number;
  allowDecimal: boolean;
  rosterHash: string;
  generatedAt: string;
  /** column index (1-based) -> component */
  columns: { col: number; subjectId: string; componentId: string; kind: string; full: number }[];
}

export type IssueCode =
  | "E_FILE_TYPE"
  | "E_FILE_SIZE"
  | "E_TEMPLATE_MISMATCH"
  | "E_TEMPLATE_OUTDATED"
  | "E_NOT_ASSIGNED"
  | "E_STRUCTURE"
  | "E_ROLL_NAME_MISMATCH"
  | "E_NOT_NUMBER"
  | "E_OUT_OF_RANGE"
  | "E_NEGATIVE"
  | "E_EXAM_LOCKED"
  | "W_EXTRA_ROW"
  | "W_MISSING";

export interface UploadIssue {
  code: IssueCode;
  severity: "error" | "warning";
  row?: number;
  col?: number;
  message: string;
}

export interface ParsedMark {
  enrollmentId: string;
  subjectId: string;
  componentId: string;
  marks: number | null;
  status: "value" | "absent" | "missing";
  row: number;
  col: number;
}

export interface MissingItem {
  enrollmentId: string;
  subjectId: string;
  roll: number;
  name: string;
  section: string;
  subjectName: string;
  kinds: string[];
}

export interface ParseExpectation {
  examId: string;
  classId: string;
  sectionId: string | null;
  version: number;
  allowDecimal: boolean;
  /** null = may enter every subject. */
  allowedSubjectIds: string[] | null;
  roster: RosterRow[];
  components: TemplateComponent[];
  className?: string;
}

export interface ParseOutcome {
  ok: boolean;
  /** "rejected" if any error; "needs_decision" if only missing; else "confirmed". */
  status: "rejected" | "needs_decision" | "confirmed";
  issues: UploadIssue[];
  marks: ParsedMark[];
  missing: MissingItem[];
  stats: { rows: number; entered: number; absent: number; missing: number; ignored: number };
}

export const MAX_ROWS = 500;
export const MAX_BYTES = 5 * 1024 * 1024;
export const SHEET_MARKS = "নম্বর";
export const SHEET_HELP = "নির্দেশনা";
export const SHEET_META = "_meta";
export const HEADER_ROWS = 4; // title, subject, component, full marks
export const FIXED_COLS = 5; // serial, roll, id, name, section
