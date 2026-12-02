import { describe, expect, it } from "vitest";
import { sampleMap } from "./fixture";
import { parseMap, type ArchitectureMap } from "./map";
import {
  checksOf,
  classify,
  groupMap,
  listenLabel,
  listenOf,
  pillCounts,
  pillState,
  routesOf,
  talksTo,
  type Placement,
} from "./zones";

const map = parseMap(sampleMap);
const placements = classify(map);
const node = (id: string) => map.nodes.find((n) => n.id === id)!;
const zoneOf = (id: string, p: Map<string, Placement> = placements) => {
  const placed = p.get(id);
  return placed?.where === "zone" ? placed.zone : placed?.where;
};

describe("zone classification (real-shaped fixture)", () => {
  it("puts sites and the internet on the internet row", () => {
    for (const id of ["internet", "site:cardlens", "site:solid-website", "site:commons"]) {
      expect(zoneOf(id), id).toBe("web");
    }
  });

  it("puts Funnel routes and what they forward to in Public front doors", () => {
    for (const id of ["edge:443", "edge:8443", "edge:10000"]) expect(zoneOf(id), id).toBe("public");
    // The three public APIs listen on loopback; the Funnel route is what makes them public.
    for (const id of ["svc:cardlens", "svc:solid-website-api", "svc:commons-public"]) {
      expect(zoneOf(id), id).toBe("public");
      expect(placements.get(id)!.reason).toMatch(/Funnel route/);
    }
  });

  it("puts serve routes and what they proxy or serve in My devices only", () => {
    for (const id of ["edge:8444", "edge:8445", "edge:8460"]) expect(zoneOf(id), id).toBe("private");
    for (const id of ["svc:commons-api", "task:hub-actions", "repo:ops-hub", "repo:commons-web-live"]) {
      expect(zoneOf(id), id).toBe("private");
    }
    expect(placements.get("svc:commons-api")!.reason).toBe(
      "The serve route Commons private site /api forwards to it.",
    );
  });

  it("puts loopback-only services, data, jobs and code in The server itself", () => {
    expect(zoneOf("svc:recognition")).toBe("inside");
    expect(placements.get("svc:recognition")!.reason).toMatch(/loopback only/);
    for (const id of [
      "svc:ollama",
      "svc:mault",
      "task:cardlens-backup",
      "task:hub-offsite-backup",
      "data:collection.json",
      "data:commons.db",
      "data:public.db",
      "repo:cardlens-live",
    ]) {
      expect(zoneOf(id), id).toBe("inside");
    }
  });

  it("places every node in the fixture", () => {
    expect(placements.size).toBe(map.nodes.length);
    expect([...placements.values()].filter((p) => p.where === "unplaced")).toEqual([]);
  });

  it("says why it could not place something", () => {
    const odd: ArchitectureMap = parseMap({
      ...sampleMap,
      nodes: [
        ...sampleMap.nodes,
        {
          id: "svc:lan",
          kind: "service",
          layer: "host",
          name: "LAN thing",
          status: "ok",
          details: { Port: "5000 (all interfaces)" },
        },
        {
          id: "svc:weird",
          kind: "service",
          layer: "host",
          name: "Weird",
          status: "ok",
          details: { Port: "5001 (somewhere)" },
        },
        {
          id: "edge:odd",
          kind: "edge",
          layer: "edge",
          name: "Odd route",
          status: "ok",
          details: { Exposure: "mystery" },
        },
        { id: "gadget", kind: "gadget", layer: "host", name: "Gadget", status: "ok", details: {} },
      ],
    });
    const p = classify(odd);
    expect(p.get("svc:lan")).toEqual({ where: "unplaced", reason: expect.stringMatching(/all interfaces/) });
    expect(p.get("svc:weird")).toEqual({ where: "unplaced", reason: expect.stringMatching(/can't read/) });
    expect(p.get("edge:odd")).toEqual({ where: "unplaced", reason: expect.stringMatching(/mystery/) });
    expect(p.get("gadget")).toEqual({ where: "unplaced", reason: expect.stringMatching(/"gadget"/) });
    expect(groupMap(odd.nodes, p).unplaced.map((i) => i.node.id)).toEqual([
      "svc:lan",
      "svc:weird",
      "edge:odd",
      "gadget",
    ]);
  });

  it("lets a Funnel route win over a serve route", () => {
    const both = parseMap({
      ...sampleMap,
      edges: [...sampleMap.edges, { from: "edge:8445", to: "svc:cardlens", kind: "proxies" }],
    });
    expect(zoneOf("svc:cardlens", classify(both))).toBe("public");
  });

  it("an all-interfaces service behind Funnel is still public", () => {
    const old = parseMap({
      ...sampleMap,
      nodes: sampleMap.nodes.map((n) =>
        n.id === "svc:solid-website-api"
          ? { ...n, details: { ...n.details, Port: "8080 (all interfaces)" } }
          : n,
      ),
    });
    expect(zoneOf("svc:solid-website-api", classify(old))).toBe("public");
    expect(listenLabel(listenOf(old.nodes.find((n) => n.id === "svc:solid-website-api")!)!)).toBe(
      "0.0.0.0:8080",
    );
  });

  it("groups each zone by section, in order", () => {
    const g = groupMap(map.nodes, placements);
    expect(g.web[0]!.node.id).toBe("internet");
    expect(g.zones.public.map((s) => s.section)).toEqual(["edge", "service"]);
    expect(g.zones.private.map((s) => s.section)).toEqual(["edge", "service", "task", "repo"]);
    expect(g.zones.inside.map((s) => s.section)).toEqual(["service", "task", "data", "repo"]);
  });
});

describe("pill state", () => {
  it("marks disabled-on-purpose things as disabled, not warnings", () => {
    expect(pillState(node("svc:ollama"))).toBe("disabled");
    expect(pillState(node("task:innovation-loop-hub"))).toBe("disabled");
    expect(pillState(node("svc:mault"))).toBe("warn");
    expect(pillState(node("task:innovation-loop-watch"))).toBe("down");
    expect(pillState(node("internet"))).toBe("unknown");
    expect(pillState(node("svc:cardlens"))).toBe("ok");
  });

  it("never hides a failing check behind disabled", () => {
    expect(pillState({ ...node("svc:ollama"), status: "bad" })).toBe("down");
  });

  it("counts by pill", () => {
    const counts = pillCounts(map.nodes);
    expect(counts.disabled).toBe(3);
    expect(counts.down).toBe(1);
    expect(counts.warn).toBe(1);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(map.nodes.length);
  });
});

describe("ports, routes, checks and links", () => {
  it("reads port and bind address", () => {
    expect(listenOf(node("svc:cardlens"))).toEqual({ port: "8787", bind: "127.0.0.1", kind: "loopback" });
    expect(listenLabel(listenOf(node("svc:cardlens"))!)).toBe("127.0.0.1:8787");
    expect(listenLabel(listenOf(node("edge:443"))!)).toBe("Funnel :443");
    expect(listenLabel(listenOf(node("edge:8445"))!)).toBe("Serve :8445");
    expect(listenOf(node("svc:ollama"))).toBeNull();
  });

  it("lists a route's handlers and the hub's checks", () => {
    expect(routesOf(node("edge:8445")).map((r) => r.path)).toEqual(["/", "/api", "/ops/api"]);
    expect(checksOf(node("svc:mault"))).toEqual([
      { name: "port:3001", word: "FAIL", ok: false },
      { name: "docker:engine", word: "FAIL", ok: false },
    ]);
  });

  it("talks to: calls, proxies, writes and backups, not runs or deploys", () => {
    expect(talksTo(map, "svc:cardlens").map((n) => n.id)).toEqual([
      "svc:recognition",
      "svc:mault",
      "data:collection.json",
    ]);
    expect(talksTo(map, "repo:cardlens")).toEqual([]);
  });
});
