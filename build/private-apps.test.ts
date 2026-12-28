// @vitest-environment node
/**
 * Plans (the real plans and system map), Home (home controls through Home
 * Assistant) and To do (a daily list) are private apps: the public build must never contain them. (Consulting is a private tab now: build/consulting-tab.test.ts.) This proves the three layers:
 * the manifests say "private" as a plain literal, the build's registry swap
 * excludes their folders, and check-dist fails a public dist that has any trace.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { excludePrivateApps, EXCLUDE_PLACEHOLDER, privateAppFolders } from "./target";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const APPS = join(ROOT, "src", "apps");
const APP_IDS = ["plans", "home", "todo"] as const;
/** What else check-dist must catch for each app, besides its folder and description. */
const EXTRA_NEEDLES: Record<(typeof APP_IDS)[number], string[]> = {
  plans: ["/api/apps/plans/"],
  // Home builds its URLs with appApiUrl("home", ...), so its hub wording stands in for the prefix.
  home: ["Home Assistant isn't answering", "refused the server's token"],
  todo: ["/api/apps/todo/", "commons-todo-unsaved", "To do"],
};

function checkPublic(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "commons-dist-"));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  const res = spawnSync(process.execPath, [join(ROOT, "scripts", "check-dist.mjs"), "public"], {
    env: { ...process.env, COMMONS_DIST_DIR: dir, VITE_NFC_GATEWAY: "" },
    encoding: "utf8",
  });
  return { code: res.status, out: `${res.stdout}${res.stderr}` };
}

const clean = { "index.html": "<!doctype html><title>Commons</title>", "app.js": "console.log('hi')" };

describe.each(APP_IDS)("%s stays out of the public build", (id) => {
  it("its manifest says private as a plain literal", () => {
    const source = readFileSync(join(APPS, id, "manifest.ts"), "utf8");
    expect(source).toMatch(/visibility:\s*"private"/);
  });

  it("the build treats its folder as private", () => {
    expect(privateAppFolders(APPS)).toContain(id);
  });

  it("the public registry glob excludes it", () => {
    const plugin = excludePrivateApps("public", APPS);
    const transform = plugin.transform as (
      this: unknown,
      code: string,
      id: string,
    ) => { code: string } | null;
    const out = transform.call(
      {
        error: (m: string) => {
          throw new Error(m);
        },
      },
      `glob(["../apps/*/App.tsx", ${EXCLUDE_PLACEHOLDER}]);`,
      "/x/src/registry/registry.ts",
    );
    expect(out?.code).toContain(`"!../apps/${id}/**"`);
  });

  it("check-dist passes a clean public dist and fails one with its folder, description or app-specific text", () => {
    expect(checkPublic(clean).code).toBe(0);
    const manifest = readFileSync(join(APPS, id, "manifest.ts"), "utf8");
    const description = /description:\s*"([^"]+)"/.exec(manifest)?.[1];
    expect(description).toBeTruthy();
    for (const needle of [`apps/${id}/`, ...EXTRA_NEEDLES[id], description!]) {
      const res = checkPublic({ ...clean, "chunk.js": `const x = ${JSON.stringify(needle)};` });
      expect(res.code, needle).toBe(1);
      expect(res.out).toContain(needle);
    }
  });

  it("check-dist's app-specific needles are in its source (so the private build has them)", () => {
    const sources = ["api.ts", "model.ts", "unsavedStorage.ts", "manifest.ts"].map((f) => {
      try {
        return readFileSync(join(APPS, id, f), "utf8");
      } catch {
        return "";
      }
    });
    for (const needle of EXTRA_NEEDLES[id]) {
      expect(
        sources.some((src) => src.includes(needle)),
        needle,
      ).toBe(true);
    }
  });
});
