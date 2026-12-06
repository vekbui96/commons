/** Pure logic and wording for the plans app (tested in model.test.ts). */
import type { Token, Tokens } from "marked";
import { ApiError } from "@/api/client";
import type { MapEdge, PlanSummary, Status, SystemMap } from "./types";

export type StatusFilter = Status | "none" | "all";

export const STATUS_LABEL: Record<Status | "none", string> = {
  idea: "Idea",
  approved: "Approved",
  "in-progress": "In progress",
  done: "Done",
  parked: "Parked",
  none: "No status",
};

/** The badge variant for a status (the word is always shown too). */
export function statusTone(status: Status | null): "" | "ok" | "warn" | "danger" {
  if (status === "done") return "ok";
  if (status === "in-progress") return "warn";
  return "";
}

export function filterPlans(plans: PlanSummary[], filter: StatusFilter): PlanSummary[] {
  if (filter === "all") return plans;
  return plans.filter((p) => (filter === "none" ? p.status === null : p.status === filter));
}

export function isStatusFilter(v: string | null): v is StatusFilter {
  return v === "all" || v === "none" || Object.hasOwn(STATUS_LABEL, v ?? "");
}

/** Where a link in a plan's markdown goes. */
export type LinkTarget =
  | { kind: "plan"; slug: string; anchor: string | null }
  | { kind: "doc"; path: string; anchor: string | null }
  | { kind: "external"; href: string }
  | { kind: "anchor"; id: string }
  | { kind: "text" };

const SLUG = /^[A-Za-z0-9._-]{1,120}$/;

/**
 * Resolves a link against the file it is in (repo-relative, `/`): a plan's main
 * file becomes its slug, any other tracked `.md` a doc path, http(s)/mailto stay
 * external, anything else (images, scripts, paths outside the repo) is plain text.
 */
export function resolveLink(fromPath: string, href: string): LinkTarget {
  const h = href.trim();
  if (/^(https?:|mailto:)/i.test(h)) return { kind: "external", href: h };
  if (/^[a-z][a-z0-9+.-]*:/i.test(h) || h.startsWith("//") || h.startsWith("/") || h.includes("\\"))
    return { kind: "text" };
  if (h.startsWith("#"))
    return h.length > 1 ? { kind: "anchor", id: anchorId(h.slice(1)) } : { kind: "text" };

  const [pathPart = "", ...rest] = h.split("#");
  const anchor = rest.length ? anchorId(rest.join("#")) : null;
  const clean = pathPart.split("?")[0] ?? "";
  const parts = fromPath.split("/").slice(0, -1);
  for (const seg of clean.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") {
      if (parts.length === 0) return { kind: "text" };
      parts.pop();
    } else parts.push(seg);
  }
  if (parts.length === 0) return { kind: "text" };
  const path = parts.join("/");
  const last = parts[parts.length - 1]!;

  if (/\.md$/i.test(last)) {
    if (parts.length === 2 && last === "README.md" && SLUG.test(parts[0]!))
      return { kind: "plan", slug: parts[0]!, anchor };
    if (parts.length === 1 && last !== "README.md" && last !== "CLAUDE.md") {
      const slug = last.replace(/\.md$/i, "");
      if (SLUG.test(slug)) return { kind: "plan", slug, anchor };
    }
    return { kind: "doc", path, anchor };
  }
  // A link to a top-level plan folder ("../2026-12-02-x/") opens that plan.
  if (parts.length === 1 && !last.includes(".") && SLUG.test(last))
    return { kind: "plan", slug: last, anchor };
  return { kind: "text" };
}

/** A heading's id (also how `#anchor` links are matched): lower case, words joined by "-". */
export function anchorId(text: string): string {
  return `pl-${text
    .toLowerCase()
    .replace(/<[^>]*>/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-")}`;
}

/** The plain text of inline tokens (for ids and comparisons). */
export function plainText(tokens: Token[] | undefined): string {
  if (!tokens) return "";
  return tokens
    .map((t) => {
      if ("tokens" in t && Array.isArray(t.tokens)) return plainText(t.tokens as Token[]);
      if (t.type === "html") return "";
      return "text" in t && typeof t.text === "string" ? t.text : "";
    })
    .join("");
}

export const isOpenQuestionsHeading = (text: string) => /open question/i.test(text);
export const isDecisionHeading = (text: string) => /decision/i.test(text);

/**
 * The open questions (the contract's rule): the list items under the first
 * heading whose text contains "open question", up to the next heading of the
 * same or a higher level. Only lists at the top level of that section count.
 */
export function openQuestions(tokens: Token[]): Tokens.ListItem[] {
  const start = tokens.findIndex(
    (t) => t.type === "heading" && isOpenQuestionsHeading(plainText((t as Tokens.Heading).tokens)),
  );
  if (start < 0) return [];
  const depth = (tokens[start] as Tokens.Heading).depth;
  const items: Tokens.ListItem[] = [];
  for (const t of tokens.slice(start + 1)) {
    if (t.type === "heading" && (t as Tokens.Heading).depth <= depth) break;
    if (t.type === "list") items.push(...(t as Tokens.List).items);
  }
  return items;
}

export function errorText(err: unknown, what: "plans" | "plan" | "doc" | "map" = "plans"): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case "plans_not_ready":
        return "The plans checkout isn't ready on the server yet (no git checkout of the plans repo).";
      case "map_not_ready":
        return "There's no system map yet: system/map.yaml isn't in the plans repo.";
      case "map_invalid": {
        const detail = typeof err.body.detail === "string" ? err.body.detail : null;
        return `The system map has a mistake${detail ? `: ${detail}` : ""}. Fix system/map.yaml in the plans repo.`;
      }
      case "not_found":
        return what === "doc"
          ? "That file isn't in the plans repo (or isn't tracked by git)."
          : "There's no such plan (or it isn't tracked by git).";
      case "file_too_large":
        return "This file is over 512 KB, too big to show here.";
      case "origin_not_allowed":
        return "This only works on the private Commons.";
    }
    if (err.status >= 500) return "The server had a problem. Try again in a moment.";
    return `That didn't work (${err.code ?? err.status}).`;
  }
  return "Couldn't reach the server. Check the connection and try again.";
}

/** "2026-12-05" -> "Dec 5, 2026". */
export function longDate(date: string | null): string | null {
  if (!date) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[Number(m[2]) - 1] ?? m[2]} ${Number(m[3])}, ${m[1]}`;
}

/* ---------- the system map ---------- */

export const KIND_LABEL: Record<string, string> = {
  person: "Person",
  site: "Site",
  service: "Service",
  app: "App",
  ai: "AI",
  loop: "Loop",
  hub: "Hub",
  vm: "VM",
  task: "Task",
  backup: "Backup",
  repo: "Repo",
  external: "External",
};

export interface GroupedNodes {
  id: string;
  label: string;
  summary: string | null;
  nodes: SystemMap["nodes"];
}

/** Nodes by group in the map's group order; nodes without a group (or an unknown one) go last, under "Other". */
export function groupNodes(map: SystemMap): GroupedNodes[] {
  const known = new Set(map.groups.map((g) => g.id));
  const out: GroupedNodes[] = map.groups.map((g) => ({
    ...g,
    nodes: map.nodes.filter((n) => n.group === g.id),
  }));
  const loose = map.nodes.filter((n) => n.group === null || !known.has(n.group));
  if (loose.length) out.push({ id: "_other", label: "Other", summary: null, nodes: loose });
  return out.filter((g) => g.nodes.length > 0);
}

/** A node's connections, both directions, with the label read from its side. */
export interface Connection {
  edge: MapEdge;
  other: string;
  out: boolean;
}

export function connectionsOf(map: SystemMap, id: string): Connection[] {
  return map.edges.flatMap((edge): Connection[] =>
    edge.from === id
      ? [{ edge, other: edge.to, out: true }]
      : edge.to === id
        ? [{ edge, other: edge.from, out: false }]
        : [],
  );
}

/** The map edge a flow step runs along, either direction; null when it has none (drawn on its own). */
export function edgeForStep(map: SystemMap, step: MapEdge): MapEdge | null {
  return (
    map.edges.find(
      (e) => (e.from === step.from && e.to === step.to) || (e.from === step.to && e.to === step.from),
    ) ?? null
  );
}

export const edgeKey = (e: MapEdge) => `${e.from}>${e.to}`;
