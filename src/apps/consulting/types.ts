/**
 * Wire shapes of /api/apps/consulting/ (docs/api-contract.md, `consulting`).
 * Money is integer cents (USD), dates are YYYY-MM-DD, timestamps ISO UTC,
 * time is whole minutes.
 */

export const OPEN_STAGES = ["lead", "talking", "proposal_sent", "active"] as const;
export const CLOSED_STAGES = ["done", "lost"] as const;
export const STAGES = [...OPEN_STAGES, ...CLOSED_STAGES] as const;
export type Stage = (typeof STAGES)[number];
export type OpenStage = (typeof OPEN_STAGES)[number];
/** A new deal may start in these (never directly in `active`; consulting-contract.md). */
export const CREATE_STAGES = ["lead", "talking", "proposal_sent"] as const;
export type CreateStage = (typeof CREATE_STAGES)[number];

export const LOST_REASONS = ["price", "timing", "no_reply", "not_a_fit", "other"] as const;
export type LostReason = (typeof LOST_REASONS)[number];

export const NOTE_KINDS = ["call", "email", "decision", "other"] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export type Billing = "hourly" | "fixed";

export interface Client {
  id: string;
  name: string;
  company: string | null;
  source: string | null;
  email: string | null;
  phone: string | null;
  contact: string | null;
  openDeals: number;
  createdAt: string;
  updatedAt: string;
}

export interface Deal {
  id: string;
  clientId: string;
  clientName: string;
  title: string;
  stage: Stage;
  open: boolean;
  /** Allowed targets for POST /deals/:id/stage (the server's table). */
  nextStages: Stage[];
  valueCents: number | null;
  lostReason: LostReason | null;
  lostNote: string | null;
  nextStep: string | null;
  nextDate: string | null;
  needsNextStep: boolean;
  stageChangedAt: string;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StageChange {
  from: Stage | null;
  to: Stage;
  lostReason: LostReason | null;
  at: string;
}

export interface Note {
  id: string;
  clientId: string;
  dealId: string | null;
  kind: NoteKind;
  body: string;
  at: string;
  createdAt: string;
  updatedAt: string;
}

export interface Totals {
  minutes: number;
  weekMinutes: number;
  earnedCents: number;
  invoicedCents: number;
  paidCents: number;
  owedCents: number;
  uninvoicedCents: number;
}

export interface Engagement {
  id: string;
  dealId: string;
  clientId: string;
  clientName: string;
  dealTitle: string;
  title: string;
  billing: Billing;
  rateCents: number | null;
  totalCents: number | null;
  currency: "USD";
  startDate: string;
  endDate: string | null;
  totals: Totals;
  createdAt: string;
  updatedAt: string;
}

export interface TimeEntry {
  id: string;
  engagementId: string;
  date: string;
  minutes: number;
  note: string | null;
  createdAt: string;
}

export interface Invoice {
  id: string;
  engagementId: string;
  number: string;
  issuedDate: string;
  amountCents: number;
  paidDate: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StageTotal {
  count: number;
  valueCents: number;
}

export interface Summary {
  date: string;
  openDeals: number;
  openValueCents: number;
  byStage: Record<Stage, StageTotal>;
  minutesThisMonth: number;
  minutesThisWeek: number;
  owedCents: number;
  paidThisMonthCents: number;
  followUpsDue: number;
  needsNextStep: number;
  backup: { file: string; local: boolean; offsite: boolean };
}

export interface Today {
  date: string;
  overdue: Deal[];
  dueToday: Deal[];
  needsNextStep: Deal[];
}

export interface ClientInput {
  name: string;
  company?: string | null;
  source?: string | null;
  email?: string | null;
  phone?: string | null;
  contact?: string | null;
}

export interface DealInput {
  clientId: string;
  title: string;
  valueCents?: number | null;
  stage?: CreateStage;
  nextStep?: string | null;
  nextDate?: string | null;
}

export interface EngagementInput {
  dealId: string;
  title?: string;
  billing: Billing;
  rateCents?: number;
  totalCents?: number;
  startDate: string;
  endDate?: string | null;
}

export interface InvoiceInput {
  engagementId: string;
  number: string;
  issuedDate: string;
  amountCents: number;
  paidDate?: string | null;
  note?: string | null;
}
