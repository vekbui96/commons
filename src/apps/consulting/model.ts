/** Pure logic and wording for the consulting app (tested in model.test.ts). */
import { ApiError } from "@/api/client";
import { CLOSED_STAGES, OPEN_STAGES, type Deal, type LostReason, type NoteKind, type Stage } from "./types";

export const STAGE_LABEL: Record<Stage, string> = {
  lead: "Lead",
  talking: "Talking",
  proposal_sent: "Proposal sent",
  active: "Active",
  done: "Done",
  lost: "Lost",
};

export const LOST_LABEL: Record<LostReason, string> = {
  price: "Price",
  timing: "Timing",
  no_reply: "No reply",
  not_a_fit: "Not a fit",
  other: "Other",
};

export const NOTE_LABEL: Record<NoteKind, string> = {
  call: "Call",
  email: "Email",
  decision: "Decision",
  other: "Other",
};

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const usdWhole = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/** Integer cents as US dollars: 450000 -> "$4,500.00" (whole: "$4,500"). */
export function money(cents: number | null | undefined, { whole = false } = {}): string {
  if (cents === null || cents === undefined) return "No value yet";
  const fmt = whole && cents % 100 === 0 ? usdWhole : usd;
  return fmt.format(cents / 100);
}

/** "12.50" / "$12.50" / "1,200" -> cents, or null when it isn't a usable amount. */
export function parseMoney(text: string): number | null {
  const clean = text.trim().replace(/^\$/, "").replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const cents = Math.round(Number(clean) * 100);
  return cents <= 100_000_000_000 ? cents : null;
}

/** Minutes shown as hours: 90 -> "1.5 h", 0 -> "0 h", 20 -> "0.33 h". */
export function hours(minutes: number): string {
  const h = minutes / 60;
  const text = Number.isInteger(h) ? String(h) : h.toFixed(2).replace(/0$/, "");
  return `${text} h`;
}

/** Hours typed by Ve ("1.5", "1:30", "0,75") -> whole minutes (1-1440), or null. */
export function parseHours(text: string): number | null {
  const t = text.trim().replace(",", ".");
  let minutes: number;
  const hm = /^(\d{1,2}):([0-5]\d)$/.exec(t);
  if (hm) minutes = Number(hm[1]) * 60 + Number(hm[2]);
  else if (/^\d*\.?\d+$/.test(t)) minutes = Math.round(Number(t) * 60);
  else return null;
  return minutes >= 1 && minutes <= 1440 ? minutes : null;
}

/** The browser's local calendar date, YYYY-MM-DD (sent as ?date=). */
export function localDate(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-08" -> "Dec 8" (with the year when it differs from `today`'s). */
export function shortDate(date: string, today?: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  const label = `${MONTHS[Number(m[2]) - 1] ?? m[2]} ${Number(m[3])}`;
  return today && today.slice(0, 4) !== m[1] ? `${label}, ${m[1]}` : label;
}

/** An ISO timestamp as a local date + time, short. */
export function when(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${shortDate(localDate(d))}, ${d.getFullYear()} · ${time}`;
}

export type DueState = "overdue" | "today" | "later" | "missing";

/** Where an open deal's next step stands against `today`. */
export function dueState(deal: Pick<Deal, "nextStep" | "nextDate" | "open">, today: string): DueState | null {
  if (!deal.open) return null;
  if (!deal.nextStep || !deal.nextDate) return "missing";
  if (deal.nextDate < today) return "overdue";
  if (deal.nextDate === today) return "today";
  return "later";
}

export interface StageGroup {
  stage: Stage;
  deals: Deal[];
  valueCents: number;
}

/** Deals bucketed by stage, in pipeline order; open stages always present, closed ones too. */
export function groupByStage(deals: Deal[]): { open: StageGroup[]; closed: StageGroup[] } {
  const group = (stage: Stage): StageGroup => {
    const list = deals.filter((d) => d.stage === stage);
    return { stage, deals: list, valueCents: list.reduce((s, d) => s + (d.valueCents ?? 0), 0) };
  };
  return { open: OPEN_STAGES.map(group), closed: CLOSED_STAGES.map(group) };
}

/** Plain words for an API error (never the raw code alone). */
export function errorText(err: unknown): string {
  if (err instanceof ApiError) {
    const field = typeof err.body.field === "string" ? err.body.field : null;
    switch (err.code) {
      case "deal_not_active":
        return "Engagements start once the deal is Active. Move the deal first.";
      case "invalid_transition":
        return "That stage move isn't allowed from here.";
      case "same_stage":
        return "The deal is already in that stage.";
      case "duplicate_number":
        return "Another invoice already has that number.";
      case "invalid_field":
        return field ? `Check the ${fieldLabel(field)}.` : "Something in the form isn't valid.";
      case "invalid_date":
        return "That date isn't valid.";
      case "not_found":
        return "It isn't there any more (deleted?).";
      case "origin_not_allowed":
        return "This only works on the private Commons.";
    }
    if (err.status >= 500) return "The server had a problem. Try again in a moment.";
    return `That didn't work (${err.code ?? err.status}).`;
  }
  return "Couldn't reach the server. Check the connection and try again.";
}

const FIELD_LABEL: Record<string, string> = {
  lostReason: "lost reason",
  valueCents: "value",
  nextStep: "next step",
  nextDate: "next date",
  rateCents: "rate",
  totalCents: "total",
  startDate: "start date",
  endDate: "end date",
  issuedDate: "issued date",
  paidDate: "paid date",
  amountCents: "amount",
  dealId: "deal",
  clientId: "client",
};

export function fieldLabel(field: string): string {
  return FIELD_LABEL[field] ?? field;
}
