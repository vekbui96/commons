// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** A stylesheet without comments, and its innermost rules (selector and declarations). */
function parse(...path: string[]) {
  const css = readFileSync(join(process.cwd(), ...path), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: (m[1] ?? "").trim(),
    body: m[2] ?? "",
    index: m.index,
  }));
  return { css, rules };
}

// The homepage header is the shared SiteHeader: its width lives in the design system's shell.css.
const ui = parse("node_modules", "@vekbui96", "design-system", "dist", "components", "shell.css");
const home = parse("src", "shell", "home.css");
const headerRules = ui.rules.filter((r) => r.selector.includes(".ui-header__inner"));

describe("homepage header width", () => {
  it("uses the full-width column on every tab from 48rem up", () => {
    const wide = ui.css.indexOf("@media (min-width: 48rem)");
    const full = headerRules.filter((r) => r.body.includes("--column-full"));
    expect(full.map((r) => r.selector)).toEqual([".ui-header__inner"]);
    expect(full[0]?.index).toBeGreaterThan(wide);
  });

  it("does not depend on the selected tab", () => {
    expect(headerRules.filter((r) => r.selector.includes("data-width"))).toEqual([]);
  });

  it("is not overridden by the homepage's own styles", () => {
    expect(home.rules.filter((r) => /home-header|ui-header__inner/.test(r.selector))).toEqual([
      expect.objectContaining({ selector: ":root:has(.ui-header.home-header)" }),
    ]);
  });
});
