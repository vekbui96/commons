import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import { sampleMap, FIXTURE_GENERATED_AT } from "./fixture";
import {
  STALE_AFTER_MS,
  connectionsOf,
  describeMapError,
  formatAge,
  groupsOf,
  isStale,
  parseMap,
  safeLinks,
  undocumentedCount,
} from "./map";

const map = parseMap(sampleMap);
const T0 = Date.parse(FIXTURE_GENERATED_AT);

describe("parseMap", () => {
  it("keeps every node and drops edges to missing nodes", () => {
    expect(map.nodes).toHaveLength(sampleMap.nodes.length);
    expect(map.edges.some((e) => e.to === "nowhere")).toBe(false);
    expect(map.edges).toHaveLength(sampleMap.edges.length - 1);
  });

  it("normalises unknown statuses, missing fields and unlisted layers", () => {
    const parsed = parseMap({
      schema: 1,
      generatedAt: FIXTURE_GENERATED_AT,
      layers: ["host"],
      nodes: [
        { id: "a", name: "A", layer: "host", status: "purple" },
        { id: "b", layer: "attic" },
        { id: "a", name: "duplicate" },
      ],
    });
    expect(parsed.nodes.map((n) => n.id)).toEqual(["a", "b"]);
    expect(parsed.nodes[0]!.status).toBe("unknown");
    expect(parsed.nodes[1]!.name).toBe("b");
    expect(parsed.nodes[1]!.documented).toBe(true);
    expect(parsed.layers).toEqual(["host", "attic"]);
    expect(parsed.edges).toEqual([]);
  });

  it.each([null, {}, { schema: 2, nodes: [] }, { schema: 1, nodes: [], generatedAt: "not a date" }])(
    "treats %j as map_invalid",
    (raw) => {
      expect(() => parseMap(raw)).toThrow(expect.objectContaining({ code: "map_invalid" }));
    },
  );
});

describe("freshness", () => {
  it("is stale only past 30 minutes", () => {
    expect(isStale(FIXTURE_GENERATED_AT, T0 + STALE_AFTER_MS)).toBe(false);
    expect(isStale(FIXTURE_GENERATED_AT, T0 + STALE_AFTER_MS + 1)).toBe(true);
    expect(isStale(FIXTURE_GENERATED_AT, T0 - 60_000)).toBe(false);
  });

  it("says how old the map is in plain words", () => {
    expect(formatAge(20_000)).toBe("just now");
    expect(formatAge(60_000)).toBe("1 min ago");
    expect(formatAge(14 * 60_000)).toBe("14 min ago");
    expect(formatAge(3 * 3_600_000)).toBe("3 h ago");
    expect(formatAge(72 * 3_600_000)).toBe("3 days ago");
  });
});

describe("drift", () => {
  it("counts undocumented nodes once plus node-less drift messages", () => {
    // commons-api-backup (undocumented and named by drift), mault (drift) + one message without a node.
    expect(undocumentedCount(map)).toBe(3);
    expect(undocumentedCount({ ...map, drift: [] })).toBe(1);
    expect(
      undocumentedCount({ ...map, drift: [], nodes: map.nodes.map((n) => ({ ...n, documented: true })) }),
    ).toBe(0);
  });
});

describe("filters and connections", () => {
  it("lists projects once, sorted", () => {
    expect(groupsOf(map)).toEqual(["cardlens", "commons", "hub", "portfolio"]);
  });

  it("lists connections in both directions", () => {
    const conns = connectionsOf(map, "svc:cardlens");
    expect(conns.filter((c) => c.direction === "in").map((c) => c.node.id)).toEqual(["edge:8443"]);
    expect(conns.filter((c) => c.direction === "out").map((c) => c.node.id)).toEqual([
      "svc:recognition",
      "svc:mault",
      "data:collection.json",
      "repo:cardlens-live",
    ]);
  });

  it("shows https links only", () => {
    expect(
      safeLinks([
        { label: "ok", url: "https://example.com" },
        { label: "js", url: "javascript:alert(1)" },
        { label: "http", url: "http://example.com" },
        { label: "junk", url: "not a url" },
      ]).map((l) => l.label),
    ).toEqual(["ok"]);
  });
});

describe("errors", () => {
  it("has a friendly sentence for each error", () => {
    expect(describeMapError(new ApiError(503, "map_not_ready", "x"))).toBe(
      "The hub hasn't written the map yet; it updates every 15 minutes.",
    );
    expect(describeMapError(new ApiError(502, "map_invalid", "x"))).toMatch(/couldn't be read/);
    expect(describeMapError(new ApiError(403, "self_request", "x"))).toMatch(/server-pc itself/);
    expect(describeMapError(new ApiError(403, "not_owner", "x"))).toMatch(/someone other/);
    expect(describeMapError(new ApiError(401, "identity_required", "x"))).toMatch(/No Tailscale identity/);
    expect(describeMapError(new TypeError("Failed to fetch"))).toMatch(/couldn't be loaded/);
  });
});
