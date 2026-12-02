/**
 * Where each part of the live map sits, in the same three reach zones as the
 * public "Server map" app (its design, not its code: apps never import each
 * other). Pure helpers over the parsed map.
 *
 * How a node is placed, first rule that matches wins:
 *  1. Sites and the internet itself (or anything "not served from this box"): On the internet.
 *  2. A route (kind edge): Funnel exposure = Public, tailnet / serve = My devices only.
 *  3. Anything a route proxies to or serves: the zone of that route (Funnel wins).
 *  4. Data: The server itself.
 *  5. A listening port on loopback: The server itself.
 *  6. A port on all interfaces with no route: not placed (reach depends on the firewall).
 *  7. No port and no route in: The server itself.
 *  Anything else is not placed, with the reason shown.
 */
import { type ArchitectureMap, type MapEdge, type MapNode, type NodeStatus } from "./map";

export type ZoneId = "public" | "private" | "inside";

export interface ZoneText {
  id: ZoneId;
  name: string;
  /** Short word next to each group, so a zone never relies on colour. */
  tag: string;
  who: string;
  why: string;
  principle: string;
  /** How the map decides something belongs here. */
  rule: string;
}

export const ZONE_ORDER: ZoneId[] = ["public", "private", "inside"];

export const ZONES: Record<ZoneId, ZoneText> = {
  public: {
    id: "public",
    name: "Public front doors",
    tag: "Public",
    who: "Anyone on the internet, through Tailscale Funnel.",
    why: "The APIs that public sites and apps call.",
    principle:
      "Each door does one job and forwards to loopback, so as little as possible faces the internet.",
    rule: "A Funnel route, or what a Funnel route forwards to.",
  },
  private: {
    id: "private",
    name: "My devices only",
    tag: "Tailnet",
    who: "Only my own devices on the tailnet, through tailscale serve.",
    why: "Private sites, dashboards, previews and admin.",
    principle: "Admin is never public.",
    rule: "A serve route (tailnet only), or what one forwards to or serves.",
  },
  inside: {
    id: "inside",
    name: "The server itself",
    tag: "Inside only",
    who: "Nothing outside the server.",
    why: "Helper services, data, scheduled jobs, backups and code on disk.",
    principle: "The data stays home and never faces the internet.",
    rule: "Loopback-only ports, data, and anything with no route in.",
  },
};

/** The kinds inside a zone, in the order they are listed. */
export const SECTION_ORDER = ["edge", "service", "task", "data", "repo"] as const;
export type SectionKind = (typeof SECTION_ORDER)[number] | "other";

export const SECTION_TITLE: Record<SectionKind, string> = {
  edge: "Routes in",
  service: "Services",
  task: "Task listeners",
  data: "Data",
  repo: "Code on disk",
  other: "Other",
};

export function sectionOf(node: MapNode): SectionKind {
  return (SECTION_ORDER as readonly string[]).includes(node.kind) ? (node.kind as SectionKind) : "other";
}

/* ---------- Status pill ---------- */

export type PillState = "ok" | "warn" | "down" | "disabled" | "unknown";

export const PILL_META: Record<PillState, { symbol: string; word: string }> = {
  ok: { symbol: "✓", word: "OK" },
  warn: { symbol: "!", word: "Warning" },
  down: { symbol: "✕", word: "Down" },
  disabled: { symbol: "–", word: "Disabled" },
  unknown: { symbol: "?", word: "Unknown" },
};

export const PILL_ORDER: PillState[] = ["down", "warn", "unknown", "disabled", "ok"];

/** Turned off on purpose: a disabled start type or task, or the hub saying so. */
export function isDisabled(node: MapNode): boolean {
  const start = node.details.Start ?? "";
  const state = node.details.State ?? "";
  return (
    /^disabled$/i.test(start) ||
    /^disabled$/i.test(state) ||
    /disabled on purpose/i.test(node.statusDetail ?? "")
  );
}

/**
 * Disabled wins over ok, warn and unknown (a stopped, disabled service is
 * expected), but never hides a failing check.
 */
export function pillState(node: MapNode): PillState {
  const map: Record<NodeStatus, PillState> = { ok: "ok", warn: "warn", bad: "down", unknown: "unknown" };
  if (node.status !== "bad" && isDisabled(node)) return "disabled";
  return map[node.status] ?? "unknown";
}

export function pillCounts(nodes: readonly MapNode[]): Record<PillState, number> {
  const counts: Record<PillState, number> = { ok: 0, warn: 0, down: 0, disabled: 0, unknown: 0 };
  for (const n of nodes) counts[pillState(n)] += 1;
  return counts;
}

/* ---------- Port, bind address, routes, checks ---------- */

export type BindKind = "loopback" | "all" | "funnel" | "tailnet" | "other";

export interface Listen {
  port?: string;
  /** Where it listens, as shown ("127.0.0.1", "0.0.0.0", "Funnel", "tailnet"). */
  bind?: string;
  kind: BindKind;
}

function urlPort(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return parsed.port || (parsed.protocol === "https:" ? "443" : "80");
  } catch {
    return undefined;
  }
}

/** Reads "8787 (loopback)", "8080 (all interfaces)" or a route's URL and exposure. */
export function listenOf(node: MapNode): Listen | null {
  if (node.kind === "edge") {
    const exposure = node.details.Exposure ?? node.layer;
    const port = urlPort(node.details.URL);
    if (/funnel|public/i.test(exposure)) return { port, bind: "Funnel", kind: "funnel" };
    if (/tailnet|serve/i.test(exposure)) return { port, bind: "tailnet", kind: "tailnet" };
    return port ? { port, kind: "other" } : null;
  }
  const raw = node.details.Port;
  if (!raw) return null;
  const port = /\d{2,5}/.exec(raw)?.[0];
  if (/loopback|127\.0\.0\.1|localhost/i.test(raw)) return { port, bind: "127.0.0.1", kind: "loopback" };
  if (/all interfaces|0\.0\.0\.0|\[::\]/i.test(raw)) return { port, bind: "0.0.0.0", kind: "all" };
  return { port, kind: "other", bind: /\((.+)\)/.exec(raw)?.[1] };
}

export function listenLabel(listen: Listen): string {
  if (listen.kind === "funnel" || listen.kind === "tailnet") {
    return `${listen.kind === "funnel" ? "Funnel" : "Serve"}${listen.port ? ` :${listen.port}` : ""}`;
  }
  if (listen.bind && listen.port) return `${listen.bind}:${listen.port}`;
  return listen.port ? `:${listen.port}` : (listen.bind ?? "");
}

/** A route's path handlers: details keys that start with "/". */
export function routesOf(node: MapNode): { path: string; target: string }[] {
  return Object.entries(node.details)
    .filter(([key]) => key.startsWith("/"))
    .map(([path, target]) => ({ path, target }));
}

/** "svc:x ok, port:8787 FAIL" as a list of hub checks. */
export function checksOf(node: MapNode): { name: string; ok: boolean; word: string }[] {
  const raw = node.details.Checks;
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const at = part.lastIndexOf(" ");
      const name = at > 0 ? part.slice(0, at) : part;
      const word = at > 0 ? part.slice(at + 1) : "";
      return { name, word, ok: /^ok$/i.test(word) };
    });
}

/** Details shown as plain facts (routes and checks get their own lists). */
export function factsOf(node: MapNode): [string, string][] {
  return Object.entries(node.details).filter(([key]) => !key.startsWith("/") && key !== "Checks");
}

/* ---------- Placement ---------- */

export type Placement =
  | { where: "web"; reason: string }
  | { where: "zone"; zone: ZoneId; reason: string }
  | { where: "unplaced"; reason: string };

const ROUTE_EDGE_KINDS = new Set(["proxies", "serves"]);

function placeRoute(node: MapNode): Placement {
  const exposure = node.details.Exposure;
  if (exposure && /funnel|public/i.test(exposure)) {
    return { where: "zone", zone: "public", reason: `A Funnel route (${exposure}).` };
  }
  if (exposure && /tailnet/i.test(exposure)) {
    return { where: "zone", zone: "private", reason: `A tailscale serve route (${exposure}).` };
  }
  if (!exposure && node.layer === "tailnet") {
    return { where: "zone", zone: "private", reason: "A route in the tailnet layer (no exposure given)." };
  }
  return {
    where: "unplaced",
    reason: exposure
      ? `A route whose exposure ("${exposure}") is neither Funnel nor tailnet.`
      : "A route with no exposure in the data.",
  };
}

/** Where every node goes, by id. */
export function classify(map: ArchitectureMap): Map<string, Placement> {
  const byId = new Map(map.nodes.map((n) => [n.id, n]));
  const out = new Map<string, Placement>();

  // Routes first: other nodes take their zone from the routes pointing at them.
  for (const node of map.nodes) {
    if (
      node.kind === "internet" ||
      node.kind === "site" ||
      /not served from this box/i.test(node.details.Hosting ?? "")
    ) {
      out.set(node.id, { where: "web", reason: "Hosted off this box." });
    } else if (node.kind === "edge") {
      out.set(node.id, placeRoute(node));
    }
  }

  const routesTo = new Map<string, { edge: MapEdge; route: MapNode; zone: ZoneId }[]>();
  for (const edge of map.edges) {
    const route = byId.get(edge.from);
    const placed = route && out.get(route.id);
    if (!route || route.kind !== "edge" || !ROUTE_EDGE_KINDS.has(edge.kind) || placed?.where !== "zone")
      continue;
    const list = routesTo.get(edge.to) ?? [];
    list.push({ edge, route, zone: placed.zone });
    routesTo.set(edge.to, list);
  }

  for (const node of map.nodes) {
    if (out.has(node.id)) continue;
    const inbound = routesTo.get(node.id) ?? [];
    const via = inbound.find((r) => r.zone === "public") ?? inbound.find((r) => r.zone === "private");
    if (via) {
      const path = via.edge.label ? ` ${via.edge.label}` : "";
      const how = via.zone === "public" ? "Funnel" : "serve";
      out.set(node.id, {
        where: "zone",
        zone: via.zone,
        reason: `The ${how} route ${via.route.name}${path} ${via.edge.kind === "serves" ? "serves" : "forwards to"} it.`,
      });
      continue;
    }
    if (node.kind === "data") {
      out.set(node.id, { where: "zone", zone: "inside", reason: "Data on the server's disk." });
      continue;
    }
    const listen = listenOf(node);
    if (listen?.kind === "loopback") {
      out.set(node.id, {
        where: "zone",
        zone: "inside",
        reason: "Listens on loopback only, and no route points at it.",
      });
    } else if (listen?.kind === "all") {
      out.set(node.id, {
        where: "unplaced",
        reason:
          "Listens on all interfaces but no Funnel or serve route points at it, so its reach depends on the firewall.",
      });
    } else if (listen) {
      out.set(node.id, {
        where: "unplaced",
        reason: `Listens on "${node.details.Port}", which the map can't read as loopback or all interfaces.`,
      });
    } else if (["service", "task", "repo"].includes(node.kind)) {
      out.set(node.id, { where: "zone", zone: "inside", reason: "No listening port and no route in." });
    } else {
      out.set(node.id, {
        where: "unplaced",
        reason: `A "${node.kind}" with no port or route the map can read.`,
      });
    }
  }
  return out;
}

export interface Placed {
  node: MapNode;
  placement: Placement;
}

export interface Grouped {
  web: Placed[];
  zones: Record<ZoneId, { section: SectionKind; items: Placed[] }[]>;
  unplaced: Placed[];
}

/** The map's nodes grouped for the page: web row, zones by section, the rest. */
export function groupMap(nodes: readonly MapNode[], placements: Map<string, Placement>): Grouped {
  const web: Placed[] = [];
  const unplaced: Placed[] = [];
  const buckets: Record<ZoneId, Map<SectionKind, Placed[]>> = {
    public: new Map(),
    private: new Map(),
    inside: new Map(),
  };
  for (const node of nodes) {
    const placement = placements.get(node.id) ?? { where: "unplaced", reason: "Not classified." };
    const item = { node, placement };
    if (placement.where === "web") web.push(item);
    else if (placement.where === "unplaced") unplaced.push(item);
    else {
      const section = sectionOf(node);
      const list = buckets[placement.zone].get(section) ?? [];
      list.push(item);
      buckets[placement.zone].set(section, list);
    }
  }
  // The internet itself first, then sites.
  web.sort((a, b) => Number(b.node.kind === "internet") - Number(a.node.kind === "internet"));
  const order: SectionKind[] = [...SECTION_ORDER, "other"];
  const zones = Object.fromEntries(
    ZONE_ORDER.map((zone) => [
      zone,
      order.flatMap((section) => {
        const items = buckets[zone].get(section);
        return items ? [{ section, items }] : [];
      }),
    ]),
  ) as Grouped["zones"];
  return { web, zones, unplaced };
}

/** Edge kinds that are "talks to" (not how code is deployed or run). */
const TALK_KINDS = new Set(["calls", "proxies", "serves", "reads", "writes", "backs-up"]);

/** What a node talks to, for the one-line "→" summary. */
export function talksTo(map: ArchitectureMap, id: string): MapNode[] {
  const byId = new Map(map.nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const out: MapNode[] = [];
  for (const edge of map.edges) {
    if (edge.from !== id || !TALK_KINDS.has(edge.kind) || seen.has(edge.to)) continue;
    const node = byId.get(edge.to);
    if (!node) continue;
    seen.add(edge.to);
    out.push(node);
  }
  return out;
}
