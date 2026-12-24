// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Style guard. Commons defines no tokens and no component styles of its own: colours,
 * fonts, the scale and every ui-* component come from the shared design system,
 * @vekbui96/design-system (src/styles/design-system.ts, src/ui/index.ts), pinned to a
 * release tag. App, shell and ui code use its semantic roles and scale tokens only.
 *
 * Fails on, anywhere in src/ (and index.html):
 *   - hex colours and colour functions (rgb, hsl, oklch, lab, lch, color-mix ...)
 *   - font-family / fontFamily / font: values other than var(--font-*) or inherit
 *   - font weights below 400
 * and in src CSS:
 *   - px lengths above 3px (hairlines, focus rings and accent strips only)
 *   - raw rem/em spacing above 0.1875rem in margin, padding, gap and inset (use --space-*)
 *   - a rule that restyles a ui-* class: a selector whose subject is a ui-* class may
 *     only place it in its parent's layout (LAYOUT_PROPS), except UI_EXCEPTIONS below
 *   - a stylesheet @import, or the package imported outside its entry points.
 *
 * Line exception: a `style-guard-allow` comment (with a reason) on the same line or the
 * line directly above. Keep those rare. A new component or role belongs in the design
 * system (Ve's repo), not here.
 */

const ROOT = process.cwd();
const ALLOW = "style-guard-allow";
const CI = Boolean(process.env.CI);
const DS_PACKAGE = "@vekbui96/design-system";
const DS_REPO = "https://github.com/vekbui96/design-system.git";
const DS = join(ROOT, "node_modules", ...DS_PACKAGE.split("/"));

/**
 * Rules that restyle a shared component, with the reason. Selector text exactly as in the
 * stylesheet (whitespace collapsed). When the design system gains a variant for one of
 * these, use it and drop the entry. A test fails on entries nothing uses any more.
 */
const UI_EXCEPTIONS: Record<string, string> = {
  ".s3d-viewer__tools .ui-button":
    "3D studio: compact icon buttons in the viewer toolbar (no icon-button size yet)",
  // design-system v1.0.0's .ui-button does not reset text-decoration, so an <a class="ui-button">
  // is underlined. Drop these two once the package resets it.
  ".pe-publish__fallback .ui-button": "Profiles editor: an <a> with button classes drops the link underline",
  ".hand-actions .ui-button": "Private homepage: the All link is an <a> with button classes",
  ".s3d-downloads .ui-button": "3D studio: the STL / 3MF download links are <a> with button classes",
  ".pp-row .ui-listrow__title":
    "Propose an app: the dashed proposal row's title is muted (a placeholder row)",
  ".pp-segmented .ui-segmented__option": "Propose form: the segmented control fills the row on phones",
};

/** What a rule aimed at a ui-* class may set: its place in the parent's layout, nothing about its look. */
const LAYOUT_PROPS =
  /^(flex|flex-grow|flex-shrink|flex-basis|order|align-self|justify-self|place-self|grid-column|grid-row|grid-area|width|min-width|max-width|margin(-[a-z-]+)?)$/;

/** ui-* classes used as hooks only (no styles of their own in the package). */
const HOOK_CLASSES = new Set(["ui-topbar", "ui-site-mark"]);

const lineRules: { name: string; pattern: RegExp }[] = [
  { name: "hex colour", pattern: /#[0-9a-fA-F]{3,8}\b/ },
  { name: "colour function", pattern: /\b(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color-mix|color)\(/ },
  {
    name: "font-family outside the design system",
    pattern: /font-family\s*:\s*(?!\s*(?:var\(--font-[\w-]+\)|inherit)\s*[;}"'\n])/,
  },
  { name: "fontFamily outside the design system", pattern: /fontFamily\s*:/ },
  { name: "font shorthand with a family", pattern: /(?:^|[\s{;])font\s*:\s*(?!\s*inherit\s*[;}"'\n])/ },
  { name: "font weight below 400", pattern: /(?:font-weight|fontWeight)\s*:\s*["']?[1-3]00\b/ },
];

const cssRules: { name: string; test: (line: string) => boolean }[] = [
  {
    name: "px length above 3px",
    test: (line) => [...line.matchAll(/(?<![\w.-])(\d*\.?\d+)px\b/g)].some((m) => Number(m[1]) > 3),
  },
  {
    name: "raw spacing (use --space-*)",
    test: (line) => {
      const decl = line.match(/^\s*(?:margin|padding|gap|row-gap|column-gap|inset)[a-z-]*\s*:(.*)$/);
      if (!decl) return false;
      return [...decl[1]!.matchAll(/(?<![\w.-])(\d*\.?\d+)r?em\b/g)].some((m) => Number(m[1]) > 0.1875);
    },
  },
  {
    name: "stylesheet @import (styles come from the design system)",
    test: (line) => /^\s*@import\b/.test(line),
  },
];

const rel = (f: string) => relative(ROOT, f).split(sep).join("/");

function srcFiles(ext: RegExp): string[] {
  return (readdirSync(join(ROOT, "src"), { recursive: true }) as string[])
    .map((f) => join(ROOT, "src", f))
    .filter((f) => ext.test(f))
    .filter((f) => !f.endsWith("guard.test.ts")); // deliberate fixtures
}

const allowed = (lines: string[], i: number) =>
  lines[i]!.includes(ALLOW) || (i > 0 && lines[i - 1]!.includes(ALLOW));

function lineViolations(): string[] {
  const found: string[] = [];
  for (const file of [...srcFiles(/\.(css|ts|tsx)$/), join(ROOT, "index.html")]) {
    const isCss = file.endsWith(".css");
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, i) => {
      if (allowed(lines, i)) return;
      const code = isCss ? line.replace(/\/\*.*?\*\//g, "") : line;
      for (const { name, pattern } of lineRules) {
        if (pattern.test(code)) found.push(`${rel(file)}:${i + 1} ${name}: ${line.trim()}`);
      }
      if (!isCss) return;
      for (const { name, test } of cssRules) {
        if (test(code)) found.push(`${rel(file)}:${i + 1} ${name}: ${line.trim()}`);
      }
    });
  }
  return found;
}

/** [selector, declarations] for every style rule; @media / @supports / @container unwrapped. */
function cssRulesOf(css: string): [string, string][] {
  const out: [string, string][] = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const walk = (t: string) => {
    let i = 0;
    while (i < t.length) {
      const open = t.indexOf("{", i);
      if (open < 0) return;
      let depth = 0;
      let close = open;
      for (; close < t.length; close++) {
        if (t[close] === "{") depth++;
        else if (t[close] === "}" && --depth === 0) break;
      }
      const prelude = t
        .slice(i, open)
        .replace(/^[\s;]+/, "")
        .trim();
      const body = t.slice(open + 1, close);
      if (/^@(media|supports|container|layer)\b/.test(prelude)) walk(body);
      else if (!prelude.startsWith("@")) out.push([prelude.replace(/\s+/g, " "), body]);
      i = close + 1;
    }
  };
  walk(text);
  return out;
}

/** The subject compound of a selector: the part after the last combinator. */
function subjectOf(selector: string): string {
  // Drop :has(...) / :not(...) / :is(...) contents so their inner combinators don't count.
  let flat = selector;
  for (let prev = ""; prev !== flat;) {
    prev = flat;
    flat = flat.replace(/\(([^()]*)\)/g, "(x)");
  }
  return (
    flat
      .trim()
      .split(/\s*[\s>+~]\s*/)
      .at(-1) ?? ""
  );
}

function uiRestyles(): string[] {
  const found: string[] = [];
  for (const file of srcFiles(/\.css$/)) {
    for (const [prelude, body] of cssRulesOf(readFileSync(file, "utf8"))) {
      if (/^(from|to|\d+%)/.test(prelude)) continue; // keyframe steps
      const props = [...body.matchAll(/(?:^|;)\s*([a-z-]+)\s*:/g)].map((m) => m[1]!);
      const look = props.filter((p) => !LAYOUT_PROPS.test(p));
      for (const selector of prelude.split(",").map((s) => s.trim())) {
        if (!/\.ui-/.test(subjectOf(selector)) || !look.length || selector in UI_EXCEPTIONS) continue;
        found.push(`${rel(file)}: ${selector} { ${look.join(", ")} }`);
      }
    }
  }
  return found;
}

describe("style guard", () => {
  it("has no colour literals, font names, big px or raw spacing in src", () => {
    expect(lineViolations()).toEqual([]);
  });

  it("restyles no ui-* class outside the documented exceptions", () => {
    expect(uiRestyles()).toEqual([]);
  });

  it("every documented exception is still used", () => {
    const all = srcFiles(/\.css$/)
      .flatMap((f) => cssRulesOf(readFileSync(f, "utf8")))
      .flatMap(([prelude]) => prelude.split(",").map((s) => s.trim()));
    for (const selector of Object.keys(UI_EXCEPTIONS)) expect(all, selector).toContain(selector);
  });

  it("keeps no local token, font or component stylesheet (they come from the package)", () => {
    const local = srcFiles(/\.(css|woff2?)$/)
      .map(rel)
      .filter((f) => /^src\/(styles|ui)\//.test(f));
    expect(local).toEqual([]);
  });

  it("imports the design system only from its entry points", () => {
    // designSystem.ts: the private homepage's opt-in styles, kept out of the public bundle's two.
    const entries = new Set([
      "src/styles/design-system.ts",
      "src/ui/index.ts",
      "src/shell/hand/designSystem.ts",
    ]);
    const importers = srcFiles(/\.(ts|tsx|css)$/)
      .filter((f) => readFileSync(f, "utf8").includes(`"${DS_PACKAGE}`))
      .map(rel)
      .filter((f) => !entries.has(f) && !f.endsWith(".test.ts"));
    expect(importers).toEqual([]);
  });

  it("every ui-* class the markup uses exists in the package", () => {
    const shipped = ["components.css", "optin/playcard.css"]
      .map((f) => readFileSync(join(DS, "dist", f), "utf8"))
      .join("\n");
    const used = new Set(
      srcFiles(/\.tsx$/)
        .filter((f) => !/\.(test|stories)\.tsx$/.test(f))
        .flatMap((f) => [...readFileSync(f, "utf8").matchAll(/\bui-[a-z0-9_-]+/g)].map((m) => m[0])),
    );
    const missing = [...used].filter(
      // `ui-mark--${tint}` and the like: a modifier prefix, built at runtime.
      (c) =>
        !HOOK_CLASSES.has(c) && !new RegExp(`\\.${c}${c.endsWith("--") ? "" : "(?![\\w-])"}`).test(shipped),
    );
    expect(missing).toEqual([]);
  });

  it("catches the things it is meant to catch", () => {
    const hit = (s: string) =>
      lineRules.some(({ pattern }) => pattern.test(s)) || cssRules.some((r) => r.test(s));
    expect(hit("color: #1f4fbf;")).toBe(true);
    expect(hit("background: rgb(0 0 0 / 0.5);")).toBe(true);
    expect(hit("color: hsl(220 70% 40%);")).toBe(true);
    expect(hit("color: oklch(60% 0.1 250);")).toBe(true);
    expect(hit("background: color-mix(in srgb, var(--accent), var(--bg));")).toBe(true);
    expect(hit('font-family: "Comic Sans MS", sans-serif;')).toBe(true);
    expect(hit("style={{ fontFamily: 'Arial' }}")).toBe(true);
    expect(hit("font: 16px Arial;")).toBe(true);
    expect(hit("font-weight: 300;")).toBe(true);
    expect(hit("  width: 24px;")).toBe(true);
    expect(hit("  padding: 1rem var(--space-2);")).toBe(true);
    expect(hit("  gap: 0.5em;")).toBe(true);
    expect(hit('@import "./tokens.css";')).toBe(true);

    expect(hit("font-family: var(--font-display);")).toBe(false);
    expect(hit("font: inherit;")).toBe(false);
    expect(hit("color: var(--accent);")).toBe(false);
    expect(hit('<a href="#/apps/units">')).toBe(false);
    expect(hit("font-weight: var(--weight-semibold);")).toBe(false);
    expect(hit("  border-left: 3px solid var(--accent);")).toBe(false);
    expect(hit("  outline: 2px solid var(--focus);")).toBe(false);
    expect(hit("  padding-top: 0.125rem;")).toBe(false);
    expect(hit("  max-width: 28rem;")).toBe(false);

    expect(subjectOf(".s3d-viewer__tools .ui-button")).toBe(".ui-button");
    expect(subjectOf(".ui-topbar .fb-trigger")).toBe(".fb-trigger");
    expect(subjectOf(":root:has(.ui-header.home-header)")).toBe(":root:has(x)");
    expect(subjectOf(".a > .ui-input:hover")).toBe(".ui-input:hover");
  });
});

/** "1.2.3" -> comparable tuple. */
const semver = (v: string) => v.split(".").map(Number) as [number, number, number];
const newer = (a: string, b: string) => {
  const [x, y] = [semver(a), semver(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!;
  return false;
};

/**
 * Version drift (like nfc-controls): the pin is a release tag of the design system, the
 * installed copy is that version, and no newer tag exists. Offline-safe: locally a newer
 * tag or no network is a warning; in CI (CI set) both fail.
 */
describe("design system version", () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
    dependencies?: Record<string, string>;
  };
  const spec = pkg.dependencies?.[DS_PACKAGE] ?? "";
  const pinned = spec.match(/^github:vekbui96\/design-system#v(\d+\.\d+\.\d+)$/)?.[1];

  it("is pinned to a release tag (github:vekbui96/design-system#vX.Y.Z)", () => {
    expect(spec).toMatch(/^github:vekbui96\/design-system#v\d+\.\d+\.\d+$/);
  });

  it("the installed copy is the pinned version (run npm install after changing the pin)", () => {
    expect(existsSync(join(DS, "package.json")), "the package is installed").toBe(true);
    const installed = JSON.parse(readFileSync(join(DS, "package.json"), "utf8")) as { version: string };
    expect(installed.version).toBe(pinned);
  });

  it("the pin is the latest tag (warns locally, fails in CI)", () => {
    let tags: string[];
    try {
      tags = execFileSync("git", ["ls-remote", "--tags", "--refs", DS_REPO], {
        encoding: "utf8",
        timeout: 15000,
        stdio: ["ignore", "pipe", "ignore"],
      })
        .split("\n")
        .map((l) => l.match(/refs\/tags\/v(\d+\.\d+\.\d+)$/)?.[1])
        .filter((v): v is string => Boolean(v));
    } catch {
      if (CI) throw new Error("could not list the design system's tags");
      console.warn("design system: offline, skipped the latest-tag check");
      return;
    }
    expect(tags.length, "the design system has release tags").toBeGreaterThan(0);
    const latest = tags.reduce((a, b) => (newer(b, a) ? b : a));
    if (pinned && newer(latest, pinned)) {
      const msg = `design system v${pinned} is pinned but v${latest} is out: update the pin in package.json`;
      if (CI) throw new Error(msg);
      console.warn("WARNING: " + msg);
    }
  }, 20000);
});
