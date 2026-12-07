/**
 * The consulting contract (docs/api-contract.md, `consulting`) as an in-memory
 * fake, for tests, stories and the mocked browser check. Every client here is
 * MADE UP (the repo is public; real client data never goes in source).
 * `import type` only, so Node can load this file as-is.
 */
import type {
  Client,
  Deal,
  Engagement,
  Invoice,
  LostReason,
  Note,
  NoteKind,
  Stage,
  StageChange,
  Summary,
  TimeEntry,
} from "./types";

export const FAKE_PREFIX = "/api/apps/consulting/";

const OPEN: Stage[] = ["lead", "talking", "proposal_sent", "active"];
const ALL: Stage[] = [...OPEN, "done", "lost"];
const REASONS: LostReason[] = ["price", "timing", "no_reply", "not_a_fit", "other"];
const KINDS: NoteKind[] = ["call", "email", "decision", "other"];
/** Allowed stage moves (consulting-contract.md, "Pipeline rules"). */
const MOVES: Record<Stage, Stage[]> = {
  lead: ["talking", "proposal_sent", "active", "lost"],
  talking: ["lead", "proposal_sent", "active", "lost"],
  proposal_sent: ["talking", "active", "lost"],
  active: ["done", "lost"],
  done: ["active"],
  lost: ["lead", "talking"],
};

export interface Reply {
  status: number;
  json: unknown;
}

type Body = Record<string, unknown>;

/** YYYY-MM-DD plus n days. */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function isoWeekStart(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7;
  return addDays(date, -day);
}

export function createFakeConsulting({ today = "2026-12-05" }: { today?: string } = {}) {
  let n = 0;
  const nextId = (p: string) => `${p}_${(++n).toString(16).padStart(16, "0")}`;
  const now = () => `${today}T18:00:00.000Z`;
  const clients = new Map<string, Client>();
  const deals = new Map<string, Deal>();
  const history = new Map<string, StageChange[]>();
  const notes = new Map<string, Note>();
  const engagements = new Map<string, Engagement>();
  const time = new Map<string, TimeEntry>();
  const invoices = new Map<string, Invoice>();

  const ok = (status: number, body: Body = {}): Reply => ({ status, json: { ok: true, ...body } });
  const err = (status: number, error: string, field?: string): Reply => ({
    status,
    json: { ok: false, error, ...(field ? { field } : {}) },
  });

  const str = (v: unknown, max: number) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
  const optStr = (v: unknown, max: number) => v === undefined || v === null || str(v, max);
  const isDate = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const isCents = (v: unknown) =>
    typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 100_000_000_000;

  function refreshClient(cid: string) {
    const c = clients.get(cid);
    if (c) c.openDeals = [...deals.values()].filter((d) => d.clientId === cid && d.open).length;
  }

  function dealFlags(d: Deal) {
    d.open = OPEN.includes(d.stage);
    d.nextStages = [...MOVES[d.stage]];
    d.needsNextStep = d.open && (d.nextStep === null || d.nextDate === null);
  }

  function totals(e: Engagement) {
    const entries = [...time.values()].filter((t) => t.engagementId === e.id);
    const ivs = [...invoices.values()].filter((i) => i.engagementId === e.id);
    const minutes = entries.reduce((s, t) => s + t.minutes, 0);
    const week = isoWeekStart(today);
    const weekMinutes = entries
      .filter((t) => t.date >= week && t.date <= addDays(week, 6))
      .reduce((s, t) => s + t.minutes, 0);
    const earnedCents =
      e.billing === "hourly" ? Math.round((minutes * (e.rateCents ?? 0)) / 60) : (e.totalCents ?? 0);
    const invoicedCents = ivs.reduce((s, i) => s + i.amountCents, 0);
    const paidCents = ivs.filter((i) => i.paidDate).reduce((s, i) => s + i.amountCents, 0);
    e.totals = {
      minutes,
      weekMinutes,
      earnedCents,
      invoicedCents,
      paidCents,
      owedCents: invoicedCents - paidCents,
      uninvoicedCents: Math.max(0, earnedCents - invoicedCents),
    };
    return e;
  }

  function addClient(input: Partial<Client> & { name: string }): Client {
    const c: Client = {
      id: nextId("cl"),
      name: input.name,
      company: input.company ?? null,
      source: input.source ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      contact: input.contact ?? null,
      openDeals: 0,
      createdAt: now(),
      updatedAt: now(),
    };
    clients.set(c.id, c);
    return c;
  }

  function addDeal(input: {
    clientId: string;
    title: string;
    stage?: Stage;
    valueCents?: number | null;
    nextStep?: string | null;
    nextDate?: string | null;
    updatedAt?: string;
    lostReason?: LostReason;
  }): Deal {
    const client = clients.get(input.clientId)!;
    const stage = input.stage ?? "lead";
    const d: Deal = {
      id: nextId("dl"),
      clientId: client.id,
      clientName: client.name,
      title: input.title,
      stage,
      open: true,
      nextStages: [],
      valueCents: input.valueCents ?? null,
      lostReason: input.lostReason ?? null,
      lostNote: null,
      nextStep: input.nextStep ?? null,
      nextDate: input.nextDate ?? null,
      needsNextStep: false,
      stageChangedAt: input.updatedAt ?? now(),
      closedAt: stage === "done" || stage === "lost" ? (input.updatedAt ?? now()) : null,
      createdAt: input.updatedAt ?? now(),
      updatedAt: input.updatedAt ?? now(),
    };
    dealFlags(d);
    deals.set(d.id, d);
    history.set(d.id, [{ from: null, to: "lead", lostReason: null, at: d.createdAt }]);
    if (stage !== "lead")
      history.get(d.id)!.push({ from: "lead", to: stage, lostReason: d.lostReason, at: d.updatedAt });
    refreshClient(client.id);
    return d;
  }

  function addEngagement(input: {
    dealId: string;
    title?: string;
    billing: "hourly" | "fixed";
    rateCents?: number;
    totalCents?: number;
    startDate: string;
    endDate?: string | null;
  }): Engagement {
    const deal = deals.get(input.dealId)!;
    const e: Engagement = {
      id: nextId("en"),
      dealId: deal.id,
      clientId: deal.clientId,
      clientName: deal.clientName,
      dealTitle: deal.title,
      title: input.title ?? deal.title,
      billing: input.billing,
      rateCents: input.billing === "hourly" ? (input.rateCents ?? null) : null,
      totalCents: input.billing === "fixed" ? (input.totalCents ?? null) : null,
      currency: "USD",
      startDate: input.startDate,
      endDate: input.endDate ?? null,
      totals: {
        minutes: 0,
        weekMinutes: 0,
        earnedCents: 0,
        invoicedCents: 0,
        paidCents: 0,
        owedCents: 0,
        uninvoicedCents: 0,
      },
      createdAt: now(),
      updatedAt: now(),
    };
    engagements.set(e.id, e);
    return totals(e);
  }

  function addNote(input: {
    clientId: string;
    dealId?: string | null;
    kind?: NoteKind;
    body: string;
    at?: string;
  }) {
    const note: Note = {
      id: nextId("nt"),
      clientId: input.clientId,
      dealId: input.dealId ?? null,
      kind: input.kind ?? "other",
      body: input.body,
      at: input.at ?? now(),
      createdAt: now(),
      updatedAt: now(),
    };
    notes.set(note.id, note);
    return note;
  }

  function addTime(engagementId: string, date: string, minutes: number, note: string | null = null) {
    const t: TimeEntry = { id: nextId("te"), engagementId, date, minutes, note, createdAt: now() };
    time.set(t.id, t);
    totals(engagements.get(engagementId)!);
    return t;
  }

  function addInvoice(input: {
    engagementId: string;
    number: string;
    issuedDate: string;
    amountCents: number;
    paidDate?: string | null;
    note?: string | null;
  }) {
    const iv: Invoice = {
      id: nextId("iv"),
      engagementId: input.engagementId,
      number: input.number,
      issuedDate: input.issuedDate,
      amountCents: input.amountCents,
      paidDate: input.paidDate ?? null,
      note: input.note ?? null,
      createdAt: now(),
      updatedAt: now(),
    };
    invoices.set(iv.id, iv);
    totals(engagements.get(iv.engagementId)!);
    return iv;
  }

  /** Made-up sample data: four fictional clients, deals in every stage. */
  function seed() {
    const t = today;
    const pottery = addClient({
      name: "Juniper Pottery (sample)",
      company: "Juniper Pottery Co.",
      source: "Referral from a friend",
      email: "hello@juniper.example",
      phone: "555-0100",
    });
    const bikes = addClient({
      name: "Northwind Bikes (sample)",
      source: "Met at a meetup",
      email: "shop@northwind.example",
    });
    const dental = addClient({
      name: "Maple Dental (sample)",
      company: "Maple Street Dental",
      source: "Website",
    });
    const bakery = addClient({ name: "Fernhill Bakery (sample)", source: "Cold email" });

    addDeal({
      clientId: pottery.id,
      title: "Online shop",
      stage: "talking",
      valueCents: 450000,
      nextStep: "Send the sitemap",
      nextDate: addDays(t, -2),
    });
    const site = addDeal({
      clientId: pottery.id,
      title: "Website refresh",
      stage: "active",
      valueCents: 600000,
      nextStep: "Review the home page",
      nextDate: t,
    });
    addDeal({
      clientId: bikes.id,
      title: "Booking system",
      stage: "proposal_sent",
      valueCents: 380000,
      nextStep: "Follow up on the proposal",
      nextDate: addDays(t, 3),
    });
    addDeal({
      clientId: bikes.id,
      title: "Inventory sheet cleanup",
      stage: "lead",
      valueCents: null,
      updatedAt: `${addDays(t, -6)}T15:00:00.000Z`,
    });
    addDeal({
      clientId: dental.id,
      title: "Patient intake forms",
      stage: "lead",
      valueCents: 150000,
      nextStep: "Intro call",
      nextDate: addDays(t, 1),
    });
    const done = addDeal({ clientId: dental.id, title: "Reviews page", stage: "done", valueCents: 90000 });
    addDeal({
      clientId: bakery.id,
      title: "Order form",
      stage: "lost",
      valueCents: 120000,
      lostReason: "timing",
    });

    addNote({
      clientId: pottery.id,
      dealId: site.id,
      kind: "decision",
      body: "Going with the simpler two-page layout; photos come from the owner.",
      at: `${addDays(t, -1)}T16:30:00.000Z`,
    });
    addNote({
      clientId: pottery.id,
      kind: "call",
      body: "Intro call. Wants online orders before spring markets.",
      at: `${addDays(t, -9)}T14:00:00.000Z`,
    });
    addNote({
      clientId: pottery.id,
      kind: "email",
      body: "Sent the questions list.",
      at: `${addDays(t, -8)}T10:00:00.000Z`,
    });

    const eng = addEngagement({
      dealId: site.id,
      title: "Website build",
      billing: "hourly",
      rateCents: 9000,
      startDate: addDays(t, -14),
    });
    addTime(eng.id, addDays(t, -10), 120, "Discovery and sitemap");
    addTime(eng.id, addDays(t, -3), 150, "Layout drafts");
    addTime(eng.id, t, 90, null);
    addInvoice({
      engagementId: eng.id,
      number: "S-2026-001",
      issuedDate: addDays(t, -7),
      amountCents: 18000,
      paidDate: addDays(t, -2),
    });
    addInvoice({
      engagementId: eng.id,
      number: "S-2026-002",
      issuedDate: addDays(t, -1),
      amountCents: 22500,
    });

    const fixed = addEngagement({
      dealId: done.id,
      billing: "fixed",
      totalCents: 90000,
      startDate: addDays(t, -40),
      endDate: addDays(t, -20),
    });
    addTime(fixed.id, addDays(t, -30), 300, "Build");
    addInvoice({
      engagementId: fixed.id,
      number: "S-2026-000",
      issuedDate: addDays(t, -20),
      amountCents: 90000,
      paidDate: addDays(t, -12),
    });
  }

  function summary(date: string): Summary {
    const list = [...deals.values()];
    const open = list.filter((d) => d.open);
    const byStage = Object.fromEntries(
      ALL.map((s) => {
        const ds = list.filter((d) => d.stage === s);
        return [s, { count: ds.length, valueCents: ds.reduce((a, d) => a + (d.valueCents ?? 0), 0) }];
      }),
    ) as Summary["byStage"];
    const month = date.slice(0, 7);
    const week = isoWeekStart(date);
    const entries = [...time.values()];
    const ivs = [...invoices.values()];
    const td = todayLists(date);
    return {
      date,
      openDeals: open.length,
      openValueCents: open.reduce((a, d) => a + (d.valueCents ?? 0), 0),
      byStage,
      minutesThisMonth: entries.filter((e) => e.date.startsWith(month)).reduce((a, e) => a + e.minutes, 0),
      minutesThisWeek: entries
        .filter((e) => e.date >= week && e.date <= addDays(week, 6))
        .reduce((a, e) => a + e.minutes, 0),
      owedCents: ivs.filter((i) => !i.paidDate).reduce((a, i) => a + i.amountCents, 0),
      paidThisMonthCents: ivs
        .filter((i) => i.paidDate?.startsWith(month))
        .reduce((a, i) => a + i.amountCents, 0),
      followUpsDue: td.overdue.length + td.dueToday.length,
      needsNextStep: td.needsNextStep.length,
      backup: { file: "consulting.db", local: true, offsite: false },
    };
  }

  function todayLists(date: string) {
    const open = [...deals.values()].filter((d) => d.open);
    return {
      date,
      overdue: open
        .filter((d) => d.nextDate && d.nextDate < date)
        .sort((a, b) => (a.nextDate ?? "").localeCompare(b.nextDate ?? "")),
      dueToday: open.filter((d) => d.nextDate === date),
      needsNextStep: open
        .filter((d) => d.needsNextStep)
        .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)),
    };
  }

  const byNewest = <T extends { updatedAt: string }>(a: T, b: T) => b.updatedAt.localeCompare(a.updatedAt);
  const notesOf = (pred: (n: Note) => boolean) =>
    [...notes.values()].filter(pred).sort((a, b) => b.at.localeCompare(a.at));

  function removeEngagement(eid: string) {
    for (const t of [...time.values()]) if (t.engagementId === eid) time.delete(t.id);
    for (const i of [...invoices.values()]) if (i.engagementId === eid) invoices.delete(i.id);
    engagements.delete(eid);
  }

  function removeDeal(did: string) {
    for (const e of [...engagements.values()]) if (e.dealId === did) removeEngagement(e.id);
    for (const nt of notes.values()) if (nt.dealId === did) nt.dealId = null;
    const d = deals.get(did);
    deals.delete(did);
    history.delete(did);
    if (d) refreshClient(d.clientId);
  }

  /** Answers one request like the real API would (the subset the UI uses, plus its errors). */
  function handle(method: string, pathname: string, search: URLSearchParams, raw: unknown): Reply {
    if (!pathname.startsWith(FAKE_PREFIX)) return err(404, "not_found");
    const parts = pathname.slice(FAKE_PREFIX.length).split("/").filter(Boolean).map(decodeURIComponent);
    const b = (raw && typeof raw === "object" ? raw : {}) as Body;
    const [res, id, sub] = parts;
    const date = search.get("date") ?? today;
    if ((res === "today" || res === "summary") && !isDate(date)) return err(400, "invalid_date");

    if (method === "GET" && res === "today") return ok(200, todayLists(date));
    if (method === "GET" && res === "summary") return ok(200, { summary: summary(date) });

    if (res === "clients") {
      if (!id && method === "GET")
        return ok(200, { clients: [...clients.values()].sort((a, c) => a.name.localeCompare(c.name)) });
      if (!id && method === "POST") {
        if (!str(b.name, 200)) return err(400, "invalid_field", "name");
        for (const f of ["company", "source", "email", "phone"])
          if (!optStr(b[f], 200)) return err(400, "invalid_field", f);
        return ok(201, { client: addClient(b as Partial<Client> & { name: string }) });
      }
      const c = id ? clients.get(id) : undefined;
      if (!c) return err(404, "not_found");
      if (method === "GET")
        return ok(200, {
          client: c,
          deals: [...deals.values()].filter((d) => d.clientId === c.id).sort(byNewest),
          notes: notesOf((x) => x.clientId === c.id),
        });
      if (method === "PATCH") {
        Object.assign(c, b, { updatedAt: now() });
        return ok(200, { client: c });
      }
      if (method === "DELETE") {
        for (const d of [...deals.values()]) if (d.clientId === c.id) removeDeal(d.id);
        for (const x of [...notes.values()]) if (x.clientId === c.id) notes.delete(x.id);
        clients.delete(c.id);
        return ok(200);
      }
    }

    if (res === "deals") {
      if (!id && method === "GET") {
        const stage = search.get("stage");
        const clientId = search.get("clientId");
        const list = [...deals.values()]
          .filter((d) => !clientId || d.clientId === clientId)
          .filter(
            (d) => !stage || (stage === "open" ? d.open : stage === "closed" ? !d.open : d.stage === stage),
          )
          .sort(byNewest);
        return ok(200, { deals: list });
      }
      if (!id && method === "POST") {
        if (typeof b.clientId !== "string" || !clients.has(b.clientId))
          return err(400, "invalid_field", "clientId");
        if (!str(b.title, 200)) return err(400, "invalid_field", "title");
        if (b.valueCents !== undefined && b.valueCents !== null && !isCents(b.valueCents))
          return err(400, "invalid_field", "valueCents");
        if (b.stage !== undefined && (!OPEN.includes(b.stage as Stage) || b.stage === "active"))
          return err(400, "invalid_field", "stage");
        if (!optStr(b.nextStep, 300)) return err(400, "invalid_field", "nextStep");
        if (b.nextDate !== undefined && b.nextDate !== null && !isDate(b.nextDate))
          return err(400, "invalid_field", "nextDate");
        return ok(201, { deal: addDeal(b as Parameters<typeof addDeal>[0]) });
      }
      const d = id ? deals.get(id) : undefined;
      if (!d) return err(404, "not_found");
      if (method === "GET" && !sub)
        return ok(200, {
          deal: d,
          history: history.get(d.id) ?? [],
          notes: notesOf((x) => x.dealId === d.id),
          engagements: [...engagements.values()].filter((e) => e.dealId === d.id),
        });
      if (method === "POST" && sub === "stage") {
        const stage = b.stage as Stage;
        if (!ALL.includes(stage)) return err(400, "invalid_field", "stage");
        if (stage === d.stage) return err(409, "same_stage");
        if (!MOVES[d.stage].includes(stage)) return err(409, "invalid_transition");
        if (stage === "lost" && !REASONS.includes(b.lostReason as LostReason))
          return err(400, "invalid_field", "lostReason");
        if (!optStr(b.lostNote, 2000)) return err(400, "invalid_field", "lostNote");
        const from = d.stage;
        d.stage = stage;
        d.lostReason = stage === "lost" ? (b.lostReason as LostReason) : null;
        d.lostNote = stage === "lost" && typeof b.lostNote === "string" ? b.lostNote : null;
        d.stageChangedAt = now();
        d.updatedAt = now();
        if (stage === "done" || stage === "lost") d.closedAt = now();
        else d.closedAt = null;
        dealFlags(d);
        history.get(d.id)!.push({ from, to: stage, lostReason: d.lostReason, at: now() });
        refreshClient(d.clientId);
        return ok(200, { deal: d, history: history.get(d.id) });
      }
      if (method === "PATCH") {
        if ("title" in b && !str(b.title, 200)) return err(400, "invalid_field", "title");
        if ("valueCents" in b && b.valueCents !== null && !isCents(b.valueCents))
          return err(400, "invalid_field", "valueCents");
        if ("nextStep" in b && !optStr(b.nextStep, 300)) return err(400, "invalid_field", "nextStep");
        if ("nextDate" in b && b.nextDate !== null && !isDate(b.nextDate))
          return err(400, "invalid_field", "nextDate");
        for (const f of ["title", "valueCents", "nextStep", "nextDate"] as const)
          if (f in b) (d as unknown as Body)[f] = b[f];
        d.updatedAt = now();
        dealFlags(d);
        return ok(200, { deal: d });
      }
      if (method === "DELETE") {
        removeDeal(d.id);
        return ok(200);
      }
    }

    if (res === "notes") {
      if (!id && method === "POST") {
        if (typeof b.clientId !== "string" || !clients.has(b.clientId))
          return err(400, "invalid_field", "clientId");
        if (
          b.dealId !== undefined &&
          b.dealId !== null &&
          deals.get(b.dealId as string)?.clientId !== b.clientId
        )
          return err(400, "invalid_field", "dealId");
        if (b.kind !== undefined && !KINDS.includes(b.kind as NoteKind))
          return err(400, "invalid_field", "kind");
        if (!str(b.body, 10000)) return err(400, "invalid_field", "body");
        return ok(201, { note: addNote(b as Parameters<typeof addNote>[0]) });
      }
      const nt = id ? notes.get(id) : undefined;
      if (!nt) return err(404, "not_found");
      if (method === "DELETE") {
        notes.delete(nt.id);
        return ok(200);
      }
    }

    if (res === "engagements") {
      if (!id && method === "POST") {
        const d = typeof b.dealId === "string" ? deals.get(b.dealId) : undefined;
        if (!d) return err(400, "invalid_field", "dealId");
        if (d.stage !== "active") return err(409, "deal_not_active");
        if (b.billing !== "hourly" && b.billing !== "fixed") return err(400, "invalid_field", "billing");
        if (b.billing === "hourly" && (!isCents(b.rateCents) || b.totalCents !== undefined))
          return err(400, "invalid_field", "rateCents");
        if (b.billing === "fixed" && (!isCents(b.totalCents) || b.rateCents !== undefined))
          return err(400, "invalid_field", "totalCents");
        if (!isDate(b.startDate)) return err(400, "invalid_field", "startDate");
        if (
          b.endDate !== undefined &&
          b.endDate !== null &&
          (!isDate(b.endDate) || (b.endDate as string) < (b.startDate as string))
        )
          return err(400, "invalid_field", "endDate");
        return ok(201, { engagement: addEngagement(b as Parameters<typeof addEngagement>[0]) });
      }
      const e = id ? engagements.get(id) : undefined;
      if (!e) return err(404, "not_found");
      if (method === "GET")
        return ok(200, {
          engagement: totals(e),
          time: [...time.values()]
            .filter((t) => t.engagementId === e.id)
            .sort((a, c) => c.date.localeCompare(a.date)),
          invoices: [...invoices.values()]
            .filter((i) => i.engagementId === e.id)
            .sort((a, c) => c.issuedDate.localeCompare(a.issuedDate)),
        });
      if (method === "DELETE") {
        removeEngagement(e.id);
        return ok(200);
      }
    }

    if (res === "time") {
      if (!id && method === "POST") {
        const e = typeof b.engagementId === "string" ? engagements.get(b.engagementId) : undefined;
        if (!e) return err(400, "invalid_field", "engagementId");
        if (!isDate(b.date)) return err(400, "invalid_field", "date");
        if (
          typeof b.minutes !== "number" ||
          !Number.isInteger(b.minutes) ||
          b.minutes < 1 ||
          b.minutes > 1440
        )
          return err(400, "invalid_field", "minutes");
        if (!optStr(b.note, 2000)) return err(400, "invalid_field", "note");
        const entry = addTime(e.id, b.date as string, b.minutes, (b.note as string | undefined) ?? null);
        return ok(201, { entry, engagement: e });
      }
      const t = id ? time.get(id) : undefined;
      if (!t) return err(404, "not_found");
      if (method === "DELETE") {
        time.delete(t.id);
        return ok(200, { engagement: totals(engagements.get(t.engagementId)!) });
      }
    }

    if (res === "invoices") {
      if (!id && method === "POST") {
        const e = typeof b.engagementId === "string" ? engagements.get(b.engagementId) : undefined;
        if (!e) return err(400, "invalid_field", "engagementId");
        if (!str(b.number, 60)) return err(400, "invalid_field", "number");
        if (!isDate(b.issuedDate)) return err(400, "invalid_field", "issuedDate");
        if (!isCents(b.amountCents)) return err(400, "invalid_field", "amountCents");
        if (
          b.paidDate !== undefined &&
          b.paidDate !== null &&
          (!isDate(b.paidDate) || (b.paidDate as string) < (b.issuedDate as string))
        )
          return err(400, "invalid_field", "paidDate");
        if ([...invoices.values()].some((i) => i.number === b.number)) return err(409, "duplicate_number");
        const invoice = addInvoice(b as Parameters<typeof addInvoice>[0]);
        return ok(201, { invoice, engagement: e });
      }
      const iv = id ? invoices.get(id) : undefined;
      if (!iv) return err(404, "not_found");
      if (method === "PATCH") {
        if ("paidDate" in b) {
          if (b.paidDate !== null && (!isDate(b.paidDate) || (b.paidDate as string) < iv.issuedDate))
            return err(400, "invalid_field", "paidDate");
          iv.paidDate = b.paidDate as string | null;
        }
        iv.updatedAt = now();
        return ok(200, { invoice: iv, engagement: totals(engagements.get(iv.engagementId)!) });
      }
      if (method === "DELETE") {
        invoices.delete(iv.id);
        return ok(200, { engagement: totals(engagements.get(iv.engagementId)!) });
      }
    }

    return err(404, "not_found");
  }

  return { clients, deals, notes, engagements, time, invoices, seed, handle, summary, todayLists };
}

export type FakeConsulting = ReturnType<typeof createFakeConsulting>;

/** A fetch that answers /api/health, /api/session and the consulting routes from the fake. */
export function fakeFetch(fake: FakeConsulting): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, "http://localhost/");
    const method = (init?.method ?? "GET").toUpperCase();
    const json = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
    if (url.pathname === "/api/health")
      return json(200, { ok: true, service: "commons", db: "ok", schemaVersion: 1, apps: ["consulting"] });
    if (url.pathname === "/api/session")
      return json(200, { ok: true, login: "owner@example.com", csrfToken: "tok" });
    const body = typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
    const reply = fake.handle(method, url.pathname, url.searchParams, body);
    return json(reply.status, reply.json);
  };
}
