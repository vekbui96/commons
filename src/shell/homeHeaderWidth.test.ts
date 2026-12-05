// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** A stylesheet without comments, and its innermost rules (selector and declarations). */
function parse(...path: string[]) {
  const css = readFileSync(join(process.cwd(), "src", ...path), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: (m[1] ?? "").trim(),
    body: m[2] ?? "",
    index: m.index,
  }));
  return { css, rules };
}

// The homepage header is the shared SiteHeader: app pages take its width from
// ui.css, the homepage narrows it to the content column in home.css.
const ui = parse("ui", "ui.css");
const home = parse("shell", "home.css");
const headerRules = ui.rules.filter((r) => r.selector.includes(".ui-header__inner"));

describe("shared header width (app pages)", () => {
  it("uses the full-width column from 48rem up", () => {
    const wide = ui.css.indexOf("@media (min-width: 48rem)");
    const full = headerRules.filter((r) => r.body.includes("--column-full"));
    expect(full.map((r) => r.selector)).toEqual([".ui-header__inner"]);
    expect(full[0]?.index).toBeGreaterThan(wide);
  });

  it("does not depend on the selected tab", () => {
    expect(headerRules.filter((r) => r.selector.includes("data-width"))).toEqual([]);
  });
});

describe("homepage header width", () => {
  const own = home.rules.filter((r) => r.selector.includes("ui-header__inner"));

  it("lines up with the content column from 48rem up", () => {
    expect(own.map((r) => r.selector)).toEqual([".ui-header.home-header .ui-header__inner"]);
    expect(own[0]?.body.trim()).toBe("max-width: calc(var(--column) + 2 * var(--gutter));");
    expect(own[0]?.index).toBeGreaterThan(home.css.indexOf("@media (min-width: 48rem)"));
    const content = home.rules.find((r) => /^\.home__main,\s*\.home__footer$/.test(r.selector));
    expect(content?.body).toContain("max-width: calc(var(--column) + 2 * var(--gutter));");
  });

  it("does not depend on the selected tab on the homepage either", () => {
    expect(own.filter((r) => r.selector.includes("data-"))).toEqual([]);
  });
});
