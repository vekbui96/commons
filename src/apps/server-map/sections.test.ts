import { describe, expect, it } from "vitest";
import { sampleMap } from "./fixture";
import { parseMap } from "./map";
import {
  actsOn,
  deployedFrom,
  isListenerTask,
  repoInfo,
  repoSync,
  reposOf,
  taskGroup,
  taskResult,
  taskSchedule,
  tasksOf,
  touchedBy,
} from "./sections";

const map = parseMap(sampleMap);
const node = (id: string) => map.nodes.find((n) => n.id === id)!;
const ids = (nodes: { id: string }[]) => nodes.map((n) => n.id);

describe("repos", () => {
  it("reads sync with main", () => {
    expect(repoSync(node("repo:solid-website"))).toEqual({ state: "warn", word: "7 commits behind" });
    expect(repoSync(node("repo:cardlens"))).toEqual({ state: "ok", word: "In sync" });
    expect(repoSync(node("repo:commons-api-live"))).toEqual({ state: "unknown", word: "Deployed copy" });
    expect(repoSync({ ...node("repo:cardlens"), details: { Sync: "no upstream" } }).word).toBe("No upstream");
    expect(repoSync({ ...node("repo:cardlens"), details: { Sync: "2 ahead, 1 behind" } }).word).toBe(
      "2 ahead, 1 behind",
    );
  });

  it("knows live copies, their sources and what runs them", () => {
    const live = repoInfo(map, node("repo:cardlens-live"));
    expect(live.role).toBe("live-copy");
    expect(ids(live.copyOf)).toEqual(["repo:cardlens"]);
    expect(ids(live.runBy)).toEqual(["svc:cardlens"]);
    const source = repoInfo(map, node("repo:cardlens"));
    expect(source.role).toBe("source");
    expect(ids(source.deploysTo)).toEqual(["site:cardlens", "repo:cardlens-live"]);
    expect(ids(source.runBy)).toEqual(["svc:cardlens"]);
  });

  it("marks repos that are their own live directory", () => {
    expect(repoInfo(map, node("repo:recognition-live")).role).toBe("own-live");
    expect(repoInfo(map, node("repo:ops-hub")).role).toBe("own-live");
  });

  it("flags a live copy whose head differs from its source", () => {
    const drifted = parseMap({
      ...sampleMap,
      nodes: sampleMap.nodes.map((n) =>
        n.id === "repo:cardlens-live" ? { ...n, details: { ...n.details, Head: "eeee555" } } : n,
      ),
    });
    const info = repoInfo(
      drifted,
      drifted.nodes.find((n) => n.id === "repo:cardlens-live")!,
    );
    expect(info.headDrift).toEqual({ live: "eeee555", source: "bbbb222", sourceName: "cardlens" });
    expect(repoInfo(map, node("repo:cardlens-live")).headDrift).toBeUndefined();
  });

  it("lists sources, then live copies, then own live directories", () => {
    const roles = reposOf(map).map((r) => r.role);
    expect(roles).toEqual([...roles].sort((a, b) => order(a) - order(b)));
    function order(role: string) {
      return ["source", "live-copy", "own-live"].indexOf(role);
    }
  });
});

describe("tasks", () => {
  it("groups tasks", () => {
    expect(taskGroup(node("task:cardlens-backup"))).toBe("backups");
    expect(taskGroup(node("task:hub-offsite-backup"))).toBe("backups");
    expect(taskGroup(node("task:hub-health"))).toBe("hub");
    expect(taskGroup(node("task:innovation-loop-watch"))).toBe("loops");
    expect(taskGroup(node("task:claude-remote-control"))).toBe("ai");
    expect(taskGroup(node("task:Palworld-Server"))).toBe("other");
    expect(tasksOf(map.nodes).map((g) => g.group)).toEqual(["backups", "hub", "loops", "ai", "other"]);
  });

  it("gives the last run as a state, with disabled-on-purpose marked", () => {
    expect(taskResult(node("task:cardlens-backup"))).toEqual({ state: "ok", word: "Last run OK" });
    expect(taskResult(node("task:hub-health"))).toEqual({ state: "ok", word: "Running" });
    expect(taskResult(node("task:innovation-loop-watch"))).toEqual({
      state: "down",
      word: "Last run failed",
    });
    expect(taskResult(node("task:Palworld-Server"))).toEqual({
      state: "disabled",
      word: "Disabled on purpose",
    });
    expect(
      taskResult({ ...node("task:Palworld-Server"), statusDetail: undefined, description: undefined }),
    ).toEqual({ state: "disabled", word: "Disabled" });
  });

  it("reads a schedule only when the data has one", () => {
    expect(taskSchedule(node("task:cardlens-backup"))).toBe("Daily 02:00 + boot");
    expect(taskSchedule(node("task:hub-health"))).toBe("Every 15 min");
    expect(taskSchedule(node("task:innovation-loop-watch"))).toBeUndefined();
  });

  it("knows what a task acts on and which tasks are listeners", () => {
    expect(actsOn(map, "task:cardlens-backup")).toEqual([
      { node: node("data:collection.json"), how: "backs-up" },
    ]);
    expect(isListenerTask(map, node("task:hub-actions"))).toBe(true);
    expect(isListenerTask(map, node("task:cardlens-backup"))).toBe(false);
  });
});

describe("links from host cards", () => {
  it("finds the repo a service is deployed from and the tasks that touch it", () => {
    expect(ids(deployedFrom(map, "svc:cardlens"))).toEqual(["repo:cardlens"]);
    expect(ids(deployedFrom(map, "svc:recognition"))).toEqual(["repo:recognition-live"]);
    expect(ids(touchedBy(map, "svc:cardlens"))).toEqual(["task:innovation-loop-cardlens-deploy"]);
    expect(ids(touchedBy(map, "data:collection.json"))).toEqual([
      "task:cardlens-backup",
      "task:hub-offsite-backup",
    ]);
  });
});
