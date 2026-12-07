// @vitest-environment node
/**
 * The Consulting tab (src/tabs/defs/consulting.ts, src/shell/consulting/) loads
 * the private <consulting-desk>. Neither the panel nor the element loader may
 * reach the public build. This proves the layers: the tab def says "private"
 * as a plain literal, the public tabs glob excludes it, nothing else imports
 * src/shell/consulting/, and check-dist fails a public dist with any trace.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { excludePrivateTabs, privateTabIds, TAB_EXCLUDE_PLACEHOLDER } from "./target";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(ROOT, "src");
const DEFS = join(SRC, "tabs", "defs");

function checkDist(target: "public" | "private", files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "commons-dist-"));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  const res = spawnSync(process.execPath, [join(ROOT, "scripts", "check-dist.mjs"), target], {
    env: { ...process.env, COMMONS_DIST_DIR: dir, VITE_NFC_GATEWAY: "" },
    encoding: "utf8",
  });
  return { code: res.status, out: `${res.stdout}${res.stderr}` };
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

const clean = { "index.html": "<!doctype html><title>Commons</title>", "app.js": "console.log('hi')" };

describe("the Consulting tab stays out of the public build", () => {
  it("its tab def says private as a plain literal, and is a background panel with sub-routes", () => {
    const source = readFileSync(join(DEFS, "consulting.ts"), "utf8");
    expect(source).toMatch(/visibility:\s*"private"/);
    expect(source.match(/visibility:/g)).toHaveLength(1);
    expect(source).toContain('import("@/shell/consulting/ConsultingPanel")');
    expect(source).toContain('import("@/shell/consulting/background")');
    expect(source).toMatch(/subroutes:\s*true/);
  });

  it("the public tabs glob excludes it; the private one does not", () => {
    expect(privateTabIds(DEFS)).toContain("consulting");
    const run = (target: "public" | "private") => {
      const plugin = excludePrivateTabs(target, DEFS);
      const transform = plugin.transform as (
        this: unknown,
        code: string,
        id: string,
      ) => { code: string } | null;
      return transform.call(
        {
          error: (m: string) => {
            throw new Error(m);
          },
        },
        `glob(["./defs/*.ts", ${TAB_EXCLUDE_PLACEHOLDER}]);`,
        "/x/src/tabs/registry.ts",
      );
    };
    expect(run("public")?.code).toContain('"!./defs/consulting.ts"');
    expect(run("private")?.code ?? "").not.toContain('"!./defs/consulting.ts"');
  });

  it("only the private tab def (and the folder's own files) import src/shell/consulting/", () => {
    const importers = sourceFiles(SRC)
      .filter((f) => !relative(SRC, f).split("\\").join("/").startsWith("shell/consulting/"))
      .filter((f) => /shell\/consulting\//.test(readFileSync(f, "utf8")))
      .map((f) => relative(SRC, f).split("\\").join("/"));
    expect(importers).toEqual(["tabs/defs/consulting.ts"]);
  });

  it("no loader path or host outside the folder: paths only, from location.origin", () => {
    const config = readFileSync(join(SRC, "shell", "consulting", "config.ts"), "utf8");
    expect(config).toContain('"/consulting/embed/v1.js"');
    expect(config).not.toMatch(/https?:\/\/|ts\.net/);
  });

  it("check-dist fails a public dist with the panel, the loader path, the poller or the API path", () => {
    expect(checkDist("public", clean).code).toBe(0);
    for (const needle of [
      "shell/consulting/ConsultingPanel",
      "/consulting/embed/",
      "shell/consulting/background",
      "/api/apps/consulting/",
      "defs/consulting.ts",
    ]) {
      const res = checkDist("public", { ...clean, "chunk.js": `const x = ${JSON.stringify(needle)};` });
      expect(res.code, needle).toBe(1);
      expect(res.out).toContain(needle);
    }
  });

  it("check-dist fails a private dist that lost the panel or the loader", () => {
    const res = checkDist("private", clean);
    expect(res.code).toBe(1);
    expect(res.out).toContain("Consulting panel (shell/consulting/ConsultingPanel) is missing");
    expect(res.out).toContain("consulting desk loader path (/consulting/embed/) is missing");
  });
});
