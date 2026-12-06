/**
 * Calls to /api/apps/consulting/ (private build only), all through
 * src/api/client.ts: reads with getJson, writes with sendJson (CSRF token from
 * /api/session). Contract: docs/api-contract.md (`consulting`).
 */
import { apiUrl, getJson, sendJson } from "@/api/client";
import type {
  Client,
  ClientInput,
  Deal,
  DealInput,
  Engagement,
  EngagementInput,
  Invoice,
  InvoiceInput,
  LostReason,
  Note,
  NoteKind,
  Stage,
  StageChange,
  Summary,
  TimeEntry,
  Today,
} from "./types";

/** Written out in full so check-dist can find it in the private build. */
export const PREFIX = "/api/apps/consulting/";

type Method = "POST" | "PATCH" | "DELETE";

export function makeApi(base: string | null) {
  const url = (path: string) => apiUrl(`${PREFIX}${path}`, base);
  const get = <T>(path: string) => getJson<T>(url(path));
  const send = <T>(path: string, method: Method, body?: unknown) =>
    sendJson<T>(url(path), method, body, base);
  const id = (kind: string, value: string) => `${kind}/${encodeURIComponent(value)}`;
  const q = (params: Record<string, string | undefined>) => {
    const s = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) s.set(k, v);
    const text = s.toString();
    return text ? `?${text}` : "";
  };

  return {
    today: (date: string) => get<Today>(`today${q({ date })}`),
    summary: (date: string) => get<{ summary: Summary }>(`summary${q({ date })}`).then((r) => r.summary),

    clients: () => get<{ clients: Client[] }>("clients").then((r) => r.clients),
    client: (cid: string) => get<{ client: Client; deals: Deal[]; notes: Note[] }>(id("clients", cid)),
    createClient: (input: ClientInput) =>
      send<{ client: Client }>("clients", "POST", input).then((r) => r.client),
    updateClient: (cid: string, patch: Partial<ClientInput>) =>
      send<{ client: Client }>(id("clients", cid), "PATCH", patch).then((r) => r.client),
    deleteClient: (cid: string) => send<unknown>(id("clients", cid), "DELETE"),

    deals: (filter: { stage?: string; clientId?: string } = {}) =>
      get<{ deals: Deal[] }>(`deals${q(filter)}`).then((r) => r.deals),
    deal: (did: string) =>
      get<{ deal: Deal; history: StageChange[]; notes: Note[]; engagements: Engagement[] }>(id("deals", did)),
    createDeal: (input: DealInput) => send<{ deal: Deal }>("deals", "POST", input).then((r) => r.deal),
    updateDeal: (did: string, patch: Partial<Pick<Deal, "title" | "valueCents" | "nextStep" | "nextDate">>) =>
      send<{ deal: Deal }>(id("deals", did), "PATCH", patch).then((r) => r.deal),
    moveDeal: (did: string, stage: Stage, lost?: { lostReason: LostReason; lostNote?: string }) =>
      send<{ deal: Deal; history: StageChange[] }>(`${id("deals", did)}/stage`, "POST", { stage, ...lost }),
    deleteDeal: (did: string) => send<unknown>(id("deals", did), "DELETE"),

    addNote: (input: { clientId: string; dealId?: string; kind: NoteKind; body: string }) =>
      send<{ note: Note }>("notes", "POST", input).then((r) => r.note),
    deleteNote: (nid: string) => send<unknown>(id("notes", nid), "DELETE"),

    engagement: (eid: string) =>
      get<{ engagement: Engagement; time: TimeEntry[]; invoices: Invoice[] }>(id("engagements", eid)),
    createEngagement: (input: EngagementInput) =>
      send<{ engagement: Engagement }>("engagements", "POST", input).then((r) => r.engagement),

    addTime: (input: { engagementId: string; date: string; minutes: number; note?: string }) =>
      send<{ entry: TimeEntry; engagement: Engagement }>("time", "POST", input),
    deleteTime: (tid: string) => send<{ engagement: Engagement }>(id("time", tid), "DELETE"),

    addInvoice: (input: InvoiceInput) =>
      send<{ invoice: Invoice; engagement: Engagement }>("invoices", "POST", input),
    updateInvoice: (iid: string, patch: { paidDate: string | null }) =>
      send<{ invoice: Invoice; engagement: Engagement }>(id("invoices", iid), "PATCH", patch),
    deleteInvoice: (iid: string) => send<{ engagement: Engagement }>(id("invoices", iid), "DELETE"),
  };
}

export type ConsultingApi = ReturnType<typeof makeApi>;
