// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function checkDist(target: "public" | "private", files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "commons-dist-"));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  const res = spawnSync(process.execPath, [join(ROOT, "scripts", "check-dist.mjs"), target], {
    env: { ...process.env, COMMONS_DIST_DIR: dir, VITE_NFC_GATEWAY: "" },
    encoding: "utf8",
  });
  return { code: res.status, out: `${res.stdout}${res.stderr}` };
}

const clean = { "index.html": "<!doctype html><title>Commons</title>", "app.js": "console.log('hi')" };

describe("check-dist: resume tailor private screens", () => {
  it("passes a public build with none of them", () => {
    const res = checkDist("public", clean);
    expect(res.out).toMatch(/check-dist \(public\)/);
    expect(res.code).toBe(0);
  });

  for (const needle of ["resume-tailor/private-ai", "/api/apps/resume-tailor/", "Rewrite with AI"]) {
    it(`fails a public build that contains ${needle}`, () => {
      const res = checkDist("public", { ...clean, "chunk.js": `const x = ${JSON.stringify(needle)};` });
      expect(res.code).toBe(1);
      expect(res.out).toContain(needle);
    });
  }

  it("fails a private build without them", () => {
    const res = checkDist("private", clean);
    expect(res.code).toBe(1);
    expect(res.out).toMatch(/resume tailor private module .* is missing/);
  });

  it("the app loads the private module only behind the build-time private literal", () => {
    const app = readFileSync(join(ROOT, "src", "apps", "resume-tailor", "App.tsx"), "utf8");
    const imports = [...app.matchAll(/import\(\s*["']\.\/private-ai\/[^"']+["']\s*\)/g)];
    expect(imports).toHaveLength(1);
    expect(app).toMatch(
      /import\.meta\.env\.COMMONS_TARGET === "private" \? lazy\(\(\) => import\("\.\/private-ai\/PrivateAi"\)\) : null/,
    );
    expect(app).not.toMatch(/^import .*private-ai/m);
  });
});
