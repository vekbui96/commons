// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function checkDist(target: "public" | "private", files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "commons-dist-"));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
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

describe("check-dist: live feedback", () => {
  for (const needle of [
    "shell/feedback/FeedbackRoot",
    "shell/feedback/capture",
    "Live feedback",
    "modern-screenshot",
    "shell/feedback/proposal",
    "Propose a private app",
    "Propose a public app",
    "Claude will write a plan for you to approve",
  ]) {
    it(`fails a public build that contains ${needle}`, () => {
      const res = checkDist("public", { ...clean, "chunk.js": `const x = ${JSON.stringify(needle)};` });
      expect(res.code).toBe(1);
      expect(res.out).toContain(needle);
    });
  }

  it("fails a private build without it", () => {
    const res = checkDist("private", clean);
    expect(res.code).toBe(1);
    expect(res.out).toMatch(/feedback toolbar module .* is missing/);
  });

  it("main.tsx loads it only behind the build-time private literal, and names none of the needles", () => {
    const main = readFileSync(join(ROOT, "src", "main.tsx"), "utf8");
    expect(main).toMatch(
      /if \(import\.meta\.env\.COMMONS_TARGET === "private"\) \{\s*void import\("\.\/shell\/feedback\/start"\)/,
    );
    expect([...main.matchAll(/shell\/feedback\//g)]).toHaveLength(1);
    for (const needle of [
      "shell/feedback/FeedbackRoot",
      "shell/feedback/capture",
      "Live feedback",
      "modern-screenshot",
    ]) {
      expect(main).not.toContain(needle);
    }
  });

  it("shared code (src/ui, src/api) never names the feedback feature", () => {
    for (const file of [
      "ui/HeaderAction.tsx",
      "ui/headerActionStore.ts",
      "ui/ListEnd.tsx",
      "ui/listEndStore.ts",
      "shell/Home.tsx",
      "ui/AppShell.tsx",
      "api/client.ts",
    ]) {
      const text = readFileSync(join(ROOT, "src", file), "utf8");
      expect(text, file).not.toMatch(/feedback|modern-screenshot|propos/i);
    }
  });
});

describe("check-dist: component library (private, /components/)", () => {
  for (const needle of [
    "commons-feedback-addon",
    "storybook/feedback",
    "Every reusable component across my sites",
  ]) {
    it(`fails a public build that contains ${needle}`, () => {
      const res = checkDist("public", { ...clean, "chunk.js": `const x = ${JSON.stringify(needle)};` });
      expect(res.code).toBe(1);
      expect(res.out).toContain(needle);
    });
  }

  for (const file of ["components/index.html", "sb-manager/runtime.js", "assets/sb-addons/x.js"]) {
    it(`fails a public build with ${file}`, () => {
      const res = checkDist("public", { ...clean, [file]: "storybook" });
      expect(res.code).toBe(1);
      expect(res.out).toMatch(/component library files in the public build/);
    });
  }
});
