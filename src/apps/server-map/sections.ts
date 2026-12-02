/**
 * The two sections under the host box: Repos (where the running code comes
 * from) and Tasks (scheduled jobs), plus the links that tie service cards to
 * them ("Deployed from", "Touched by"). Pure helpers over the parsed map; they
 * show only what the data has.
 */
import type { ArchitectureMap, MapNode } from "./map";
import { listenOf, type PillState } from "./zones";

const byIdOf = (map: ArchitectureMap) => new Map(map.nodes.map((n) => [n.id, n]));

/** The element id of a card. Repos and tasks have their own cards below the host box. */
export function domIdOf(node: Pick<MapNode, "id" | "kind">): string {
  const prefix = node.kind === "repo" ? "sm-repo" : node.kind === "task" ? "sm-task" : "sm-item";
  return `${prefix}-${node.id.replace(/[^A-Za-z0-9_-]/g, "_")}`;
}

/** A task that listens on a port or sits behind a route also shows in the host box. */
export function isListenerTask(map: ArchitectureMap, node: MapNode): boolean {
  if (node.kind !== "task") return false;
  if (listenOf(node)) return true;
  return map.edges.some((e) => e.to === node.id && (e.kind === "proxies" || e.kind === "serves"));
}

/* ---------- Repos ---------- */

export interface RepoSync {
  state: PillState;
  word: string;
}

/** "0 ahead, 7 behind (as of fetch ...)", "no upstream", or a deployed copy without git. */
export function repoSync(node: MapNode): RepoSync {
  const sync = node.details.Sync;
  if (!sync) {
    return /^no\b/i.test(node.details.Git ?? "")
      ? { state: "unknown", word: "Deployed copy" }
      : { state: "unknown", word: "No sync data" };
  }
  if (/no upstream/i.test(sync)) return { state: "unknown", word: "No upstream" };
  const ahead = Number(/(\d+)\s+ahead/.exec(sync)?.[1] ?? 0);
  const behind = Number(/(\d+)\s+behind/.exec(sync)?.[1] ?? 0);
  if (behind > 0 && ahead > 0) return { state: "warn", word: `${ahead} ahead, ${behind} behind` };
  if (behind > 0) return { state: "warn", word: `${behind} ${behind === 1 ? "commit" : "commits"} behind` };
  if (ahead > 0) return { state: "warn", word: `${ahead} ${ahead === 1 ? "commit" : "commits"} ahead` };
  return { state: "ok", word: "In sync" };
}

export type RepoRole = "own-live" | "live-copy" | "source";

export interface RepoInfo {
  node: MapNode;
  role: RepoRole;
  sync: RepoSync;
  /** Repos this one is a live copy of (deploys into it). */
  copyOf: MapNode[];
  /** Where it deploys: sites and live copies. */
  deploysTo: MapNode[];
  /** Services, tasks and routes that run or serve it or its live copies. */
  runBy: MapNode[];
  /** The live copy's head differs from its source's head. */
  headDrift?: { live: string; source: string; sourceName: string };
  dirty: boolean;
}

export function repoInfo(map: ArchitectureMap, node: MapNode): RepoInfo {
  const byId = byIdOf(map);
  const from = (kind: string, to: string) =>
    map.edges.filter((e) => e.to === to && e.kind === kind).flatMap((e) => byId.get(e.from) ?? []);
  const runnersOf = (id: string) =>
    map.edges
      .filter((e) => e.to === id && ["runs", "serves"].includes(e.kind))
      .flatMap((e) => byId.get(e.from) ?? []);

  const copyOf = from("deploys", node.id).filter((n) => n.kind === "repo");
  const deploysTo = map.edges
    .filter((e) => e.from === node.id && e.kind === "deploys")
    .flatMap((e) => byId.get(e.to) ?? []);
  const runBy = [
    ...new Map(
      [node, ...deploysTo.filter((d) => d.kind === "repo")]
        .flatMap((r) => runnersOf(r.id))
        .map((n) => [n.id, n]),
    ).values(),
  ];
  const directlyRun = runnersOf(node.id).length > 0;
  const role: RepoRole = copyOf.length > 0 ? "live-copy" : directlyRun ? "own-live" : "source";

  const source = copyOf[0];
  const liveHead = node.details.Head;
  const sourceHead = source?.details.Head;
  const headDrift =
    source && liveHead && sourceHead && liveHead !== sourceHead
      ? { live: liveHead, source: sourceHead, sourceName: source.name }
      : undefined;

  return {
    node,
    role,
    sync: repoSync(node),
    copyOf,
    deploysTo,
    runBy,
    headDrift,
    dirty: /^yes$/i.test(node.details.Dirty ?? ""),
  };
}

export const ROLE_TEXT: Record<RepoRole, string> = {
  "own-live": "Its own live directory",
  "live-copy": "Live copy",
  source: "Source checkout",
};

/** Sources first, then their live copies, then repos that are their own live directory. */
export function reposOf(map: ArchitectureMap, nodes: readonly MapNode[] = map.nodes): RepoInfo[] {
  const rank: Record<RepoRole, number> = { source: 0, "live-copy": 1, "own-live": 2 };
  return nodes
    .filter((n) => n.kind === "repo")
    .map((n) => repoInfo(map, n))
    .sort((a, b) => rank[a.role] - rank[b.role] || a.node.name.localeCompare(b.node.name));
}

/* ---------- Tasks ---------- */

export type TaskGroup = "backups" | "hub" | "loops" | "ai" | "other";

export const TASK_GROUP_ORDER: TaskGroup[] = ["backups", "hub", "loops", "ai", "other"];

export const TASK_GROUP_TITLE: Record<TaskGroup, string> = {
  backups: "Backups",
  hub: "Ops hub",
  loops: "Innovation loops",
  ai: "AI runner",
  other: "Other",
};

export function taskGroup(node: MapNode): TaskGroup {
  const text = `${node.id} ${node.name}`;
  if (/backup/i.test(text)) return "backups";
  if (/innovation|loop/i.test(text)) return "loops";
  if (/claude|ollama|\bai\b/i.test(text)) return "ai";
  if (node.group === "hub" || /\bhub[-:]/i.test(node.id)) return "hub";
  return "other";
}

export interface TaskResult {
  state: PillState;
  word: string;
}

/** The last run's result: "0x0 (ok)", "0x41301 (ok)" (running), "0x41306 (failed)". */
export function taskResult(node: MapNode): TaskResult {
  const state = node.details.State ?? "";
  const result = node.details["Last result"] ?? "";
  if (/^disabled$/i.test(state)) {
    return {
      state: "disabled",
      word: /on purpose/i.test(`${node.statusDetail ?? ""} ${node.description ?? ""}`)
        ? "Disabled on purpose"
        : "Disabled",
    };
  }
  if (node.status === "bad" || /fail/i.test(result)) return { state: "down", word: "Last run failed" };
  if (/^running$/i.test(state)) return { state: node.status === "warn" ? "warn" : "ok", word: "Running" };
  if (node.status === "warn") return { state: "warn", word: "Warning" };
  if (/ok/i.test(result)) return { state: "ok", word: "Last run OK" };
  return { state: "unknown", word: result ? "Unknown result" : "Never run" };
}

/** The schedule, when the data says it (the hub writes it in the description, if at all). */
export function taskSchedule(node: MapNode): string | undefined {
  if (node.details.Schedule) return node.details.Schedule;
  if (node.details.Trigger) return node.details.Trigger;
  const desc = node.description ?? "";
  const match = /^(daily|weekly|hourly|every|logon|at logon|on boot|boot)[^;.]*/i.exec(desc);
  return match?.[0].trim();
}

/** What a task acts on: everything its edges point at. */
export function actsOn(map: ArchitectureMap, id: string): { node: MapNode; how: string }[] {
  const byId = byIdOf(map);
  return map.edges
    .flatMap((e) => {
      if (e.from !== id) return [];
      const node = byId.get(e.to);
      return node ? [{ node, how: e.label ?? e.kind }] : [];
    })
    .sort((a, b) => a.how.localeCompare(b.how));
}

export function tasksOf(nodes: readonly MapNode[]): { group: TaskGroup; tasks: MapNode[] }[] {
  const tasks = nodes.filter((n) => n.kind === "task");
  return TASK_GROUP_ORDER.flatMap((group) => {
    const list = tasks.filter((t) => taskGroup(t) === group).sort((a, b) => a.name.localeCompare(b.name));
    return list.length > 0 ? [{ group, tasks: list }] : [];
  });
}

/* ---------- Links from host cards ---------- */

/** The source repos a service's code is deployed from (via the live copy it runs). */
export function deployedFrom(map: ArchitectureMap, id: string): MapNode[] {
  const byId = byIdOf(map);
  const runs = map.edges
    .filter((e) => e.from === id && (e.kind === "runs" || e.kind === "serves"))
    .flatMap((e) => byId.get(e.to) ?? [])
    .filter((n) => n.kind === "repo");
  const out = new Map<string, MapNode>();
  for (const repo of runs) {
    const sources = map.edges
      .filter((e) => e.to === repo.id && e.kind === "deploys")
      .flatMap((e) => byId.get(e.from) ?? [])
      .filter((n) => n.kind === "repo");
    for (const n of sources.length > 0 ? sources : [repo]) out.set(n.id, n);
  }
  return [...out.values()];
}

/** Tasks that act on a node or on the code it runs. */
export function touchedBy(map: ArchitectureMap, id: string): MapNode[] {
  const byId = byIdOf(map);
  const runs = new Set(map.edges.filter((e) => e.from === id && e.kind === "runs").map((e) => e.to));
  const out = new Map<string, MapNode>();
  for (const e of map.edges) {
    if (e.to !== id && !runs.has(e.to)) continue;
    const from = byId.get(e.from);
    if (from?.kind === "task" && from.id !== id) out.set(from.id, from);
  }
  return [...out.values()];
}
