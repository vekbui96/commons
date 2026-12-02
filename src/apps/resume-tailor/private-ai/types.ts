/**
 * The resume-tailor AI rewrite contract, as types. Source of truth:
 * docs/api-contract.md, "resume-tailor: private AI rewrite". Private build only.
 */

export type JobState =
  | "queued"
  | "analysing"
  | "needs_answers"
  | "rewriting"
  | "ready"
  | "done"
  | "archived"
  | "failed"
  | "cancelled";

export type Phase = "analyse" | "rewrite" | "revise" | "redo";

export type WaitReason = "runner_not_installed" | "budget_hold" | "daily_cap" | "runner_unavailable";

export type JobError =
  | "timeout"
  | "max_turns"
  | "invalid_output"
  | "invalid_job"
  | "claude_not_logged_in"
  | "runner_misconfigured"
  | "runner_failed";

export interface Role {
  employer: string;
  title?: string;
  dates?: string;
}

export interface Section {
  id: string;
  heading: string;
  lines: string[];
}

export interface NewQuestion {
  topic: string;
  key: string;
  aliases: string[];
  prompt: string;
  answer?: { has: boolean; text: string };
}

export interface NewJob {
  company?: string;
  title?: string;
  posting: string;
  resume: { text: string; roles: Role[] };
  keywords: { matched: string[]; missing: string[] };
  coverage: Record<string, unknown>;
  draft: { sections: Section[] };
  questions: NewQuestion[];
}

export type QuestionStatus = "open" | "answered" | "skipped" | "context";
export type QuestionOrigin = "keyword" | "analyse" | "rewrite" | "feedback";

export interface Question {
  id: string;
  topic: string;
  key: string;
  aliases: string[];
  prompt: string;
  why: string;
  origin: QuestionOrigin;
  status: QuestionStatus;
  answer: { has: boolean; text: string } | null;
  proposedAnswer: string | null;
  factId: string | null;
  saved: boolean;
}

export type GapReason =
  "not_in_resume" | "unconfirmed" | "skipped" | "declined" | "would_need_invention" | "feedback_unconfirmed";

export interface Warning {
  kind: string;
  value: string;
  sectionId: string | null;
  note?: string;
}

export interface FactUsed {
  factId: string | null;
  questionId: string | null;
  topic: string;
  has: boolean;
  text: string;
  via: "context" | "answer";
}

export interface Version {
  n: number;
  kind: "rewrite" | "revise" | "redo";
  feedback: { text: string; sections: string[] } | null;
  model: string | null;
  runId: string | null;
  createdAt: string;
  result: {
    sections: Section[];
    changes: { sectionId: string; kind: string; detail: string; source: string }[];
    keywordsUsed: { keyword: string; sectionId: string }[];
    gapsRefused: { requirement: string; reason: GapReason | string }[];
    notes: string[];
  };
  warnings: Warning[];
  factsUsed: FactUsed[];
}

interface JobBase {
  id: string;
  state: JobState;
  phase: Phase | null;
  company: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  enqueuedAt: string;
  queuePosition: number | null;
  waitReason: WaitReason | null;
  openQuestions: number;
  currentVersion: number | null;
  revisions: number;
  maxRevisions: number;
  error: JobError | string | null;
  archivedAt: string | null;
}

export interface JobSummary extends JobBase {
  questions: number;
  versions: number;
}

export interface JobDetail extends JobBase {
  questions: Question[];
  versions: Version[];
  input: Omit<NewJob, "company" | "title" | "questions">;
  notes: string[];
  pending: { phase: "rewrite" | "revise" | "redo"; feedback: unknown; questionRound: 0 | 1 } | null;
  history: { at: string; from: string | null; to: string; note: string }[];
}

export type Counts = Partial<Record<JobState, number>>;

export interface AiStatus {
  ok: true;
  runner: { installed: boolean };
  budget: { verdict: "normal" | "no-opus" | "unknown" | "hold"; reason: string };
  model: string | null;
  today: { runs: number; cap: number; resetsAt: string };
  active: { jobId: string; phase: Phase; since: string } | null;
  queued: number;
  waitReason: WaitReason | null;
  counts: Counts;
  changeSeq: number;
}

export interface Fact {
  id: string;
  topic: string;
  key: string;
  aliases: string[];
  has: boolean;
  text: string;
  sourceJobId: string | null;
  sourceDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DiffSection {
  id: string;
  change: "added" | "removed" | "changed" | "same";
  from: Section | null;
  to: Section | null;
}

export interface Diff {
  from: number;
  to: number;
  sections: DiffSection[];
}

export interface AnswerInput {
  id: string;
  has: boolean;
  text?: string;
  save?: boolean;
}
