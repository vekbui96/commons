import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import { lex } from "./lex";
import {
  anchorId,
  connectionsOf,
  edgeForStep,
  errorText,
  filterPlans,
  groupNodes,
  openQuestions,
  plainText,
  resolveLink,
} from "./model";
import { sampleMap, samplePlans } from "./fakePlans";

describe("plans model", () => {
  it("resolves links between plans against the file's own path", () => {
    const from = "2026-12-01-garden-watering/README.md";
    expect(resolveLink(from, "../2026-11-20-rain-barrel/README.md")).toEqual({
      kind: "plan",
      slug: "2026-11-20-rain-barrel",
      anchor: null,
    });
    expect(resolveLink(from, "sensors.md")).toEqual({
      kind: "doc",
      path: "2026-12-01-garden-watering/sensors.md",
      anchor: null,
    });
    expect(resolveLink(from, "../reading-list.md")).toEqual({
      kind: "plan",
      slug: "reading-list",
      anchor: null,
    });
    expect(resolveLink(from, "../2026-11-20-rain-barrel/")).toEqual({
      kind: "plan",
      slug: "2026-11-20-rain-barrel",
      anchor: null,
    });
    expect(resolveLink(from, "../2026-11-20-rain-barrel/README.md#open-questions")).toMatchObject({
      kind: "plan",
      anchor: "pl-open-questions",
    });
    expect(resolveLink("2026-12-01-x/sub/notes.md", "../README.md")).toEqual({
      kind: "plan",
      slug: "2026-12-01-x",
      anchor: null,
    });
    expect(resolveLink(from, "#how-it-fits")).toEqual({ kind: "anchor", id: "pl-how-it-fits" });
    expect(resolveLink(from, "https://example.com/x")).toEqual({
      kind: "external",
      href: "https://example.com/x",
    });
  });

  it("shows anything else as text: outside the repo, absolute, other schemes, non-markdown", () => {
    const from = "a/README.md";
    for (const href of [
      "../../etc/passwd",
      "/abs.md",
      "D:\\projects\\plans\\x.md",
      "javascript:alert(1)",
      "file:///c/x.md",
      "//evil.example/x.md",
      "picture.png",
      "../CLAUDE.md",
      "../README.md",
    ])
      expect(resolveLink(from, href), href).toEqual(
        href.endsWith("CLAUDE.md") || href.endsWith("README.md")
          ? { kind: "doc", path: href.slice(3), anchor: null }
          : { kind: "text" },
      );
  });

  it("finds open questions the way the API counts them", () => {
    const tokens = lex(samplePlans()[0]!.markdown);
    const items = openQuestions(tokens);
    expect(items.map((i) => plainText(i.tokens))).toEqual([
      "How many zones at first?",
      "Does the log need a chart?",
      "Water on rainy days?",
    ]);
    expect(openQuestions(lex("# Plan\n\n- not a question\n"))).toEqual([]);
    const nested = lex("## Open questions for Ve\n- one\n### Detail\n- two\n## Next\n- three\n");
    expect(openQuestions(nested).map((i) => i.text)).toEqual(["one", "two"]);
  });

  it("makes heading ids that anchors match", () => {
    expect(anchorId("Ve's decisions (2026-12-01)")).toBe("pl-ves-decisions-2026-12-01");
    expect(anchorId("How it fits")).toBe("pl-how-it-fits");
  });

  it("filters plans by status, with no status as its own filter", () => {
    const plans = samplePlans().map((p) => p.summary);
    expect(filterPlans(plans, "all")).toHaveLength(6);
    expect(filterPlans(plans, "approved").map((p) => p.slug)).toEqual(["2026-12-01-garden-watering"]);
    expect(filterPlans(plans, "none").map((p) => p.slug)).toEqual(["reading-list"]);
  });

  it("groups map nodes, putting ungrouped ones under Other", () => {
    const map = sampleMap();
    const groups = groupNodes(map);
    expect(groups.map((g) => g.label)).toEqual(["People", "Web", "Home server", "Elsewhere", "Other"]);
    expect(groups.at(-1)!.nodes.map((n) => n.id)).toEqual(["loop"]);
    expect(connectionsOf(map, "api").map((c) => `${c.out ? "→" : "←"}${c.other}`)).toEqual([
      "←web-app",
      "←garden",
      "→db",
      "→worker",
    ]);
  });

  it("finds a flow step's edge in either direction, or none", () => {
    const map = sampleMap();
    expect(edgeForStep(map, { from: "db", to: "api", label: null })).toMatchObject({ from: "api", to: "db" });
    expect(edgeForStep(map, { from: "owner", to: "garden", label: null })).toBeNull();
  });

  it("explains the not-ready and invalid answers", () => {
    expect(errorText(new ApiError(503, "plans_not_ready", "/x"))).toMatch(/checkout isn't ready/);
    expect(errorText(new ApiError(503, "map_not_ready", "/x"), "map")).toMatch(/system\/map\.yaml/);
    expect(
      errorText(new ApiError(502, "map_invalid", "/x", { detail: "edge 3: unknown node 'x'" }), "map"),
    ).toBe("The system map has a mistake: edge 3: unknown node 'x'. Fix system/map.yaml in the plans repo.");
    expect(errorText(new ApiError(413, "file_too_large", "/x"), "doc")).toMatch(/512 KB/);
  });
});
