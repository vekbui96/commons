// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src", "shell", "home.css"), "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);

/** Every innermost rule, as its selector and declarations. */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selector: (m[1] ?? "").trim(),
  body: m[2] ?? "",
  index: m.index,
}));

const headerRules = rules.filter((r) => r.selector.includes(".home-header__inner"));

describe("homepage header width", () => {
  it("uses the full-width column on every tab from 48rem up", () => {
    const wide = css.indexOf("@media (min-width: 48rem)");
    const full = headerRules.filter((r) => r.body.includes("--column-full"));
    expect(full.map((r) => r.selector)).toEqual([".home-header__inner"]);
    expect(full[0]?.index).toBeGreaterThan(wide);
  });

  it("does not depend on the selected tab", () => {
    expect(headerRules.filter((r) => r.selector.includes("data-width"))).toEqual([]);
  });
});
