// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function checkDist(
  target: "public" | "private",
  files: Record<string, string>,
  env: Record<string, string> = {},
) {
  const dir = mkdtempSync(join(tmpdir(), "commons-dist-"));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  const res = spawnSync(process.execPath, [join(ROOT, "scripts", "check-dist.mjs"), target], {
    env: {
      ...process.env,
      COMMONS_DIST_DIR: dir,
      VITE_NFC_GATEWAY: "",
      VITE_NFC_LOADER: "",
      VITE_BASE: "",
      ...env,
    },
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

describe("check-dist: the private homepage (src/shell/hand/)", () => {
  for (const needle of [
    "shell/hand/",
    "Nothing is waiting on you",
    "Can't tell what's waiting",
    "commons-hand",
    "tab-consulting",
    "The desk companion and its notes",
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
    expect(res.out).toMatch(/hand homepage module .* is missing/);
  });

  it("AppRoutes.tsx loads it only behind the build-time private literal", () => {
    const routes = readFileSync(join(ROOT, "src", "shell", "AppRoutes.tsx"), "utf8");
    const gated = [
      ...routes.matchAll(
        /import\.meta\.env\.COMMONS_TARGET === "private" \? lazy\(\(\) => import\("\.\/hand\/\w+"\)\) : null/g,
      ),
    ];
    expect(gated).toHaveLength(2);
    expect([...routes.matchAll(/["']\.\/hand\//g)]).toHaveLength(2);
  });
});

describe("check-dist: the cards both homepages share (src/shell/cards/, src/shell/guest/)", () => {
  it("lets a public build have the card styles and their font", () => {
    const res = checkDist("public", { ...clean, "a.css": ".ui-playcard{font-family:Grenze}" });
    expect(res.out).toMatch(/check-dist \(public\)/);
    expect(res.code).toBe(0);
  });

  it("imports nothing from the private homepage", () => {
    for (const folder of ["cards", "guest"])
      for (const name of readdirSync(join(ROOT, "src", "shell", folder)))
        expect(readFileSync(join(ROOT, "src", "shell", folder, name), "utf8"), name).not.toMatch(
          /from "[^"]*\/(hand|ops|consulting|feedback)\//,
        );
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

describe("check-dist: base path and NFC loader (custom domain)", () => {
  const page = (base: string) => ({
    ...clean,
    "index.html": `<!doctype html><script type="module" crossorigin src="${base}assets/index-abc.js"></script>`,
  });

  it("passes when index.html loads assets from the base (/commons/ by default, / on a domain root)", () => {
    expect(checkDist("public", page("/commons/")).code).toBe(0);
    expect(checkDist("public", page("/"), { VITE_BASE: "/" }).code).toBe(0);
    expect(checkDist("public", page("./"), { VITE_BASE: "./" }).code).toBe(0);
  });

  it("fails when the assets come from another base", () => {
    const res = checkDist("public", page("/"));
    expect(res.code).toBe(1);
    expect(res.out).toMatch(/loads its assets from \/ but the base is \/commons\//);
    expect(checkDist("public", page("C:/Program Files/Git/commons/"), { VITE_BASE: "/commons/" }).code).toBe(
      1,
    );
  });

  it("refuses a loader setting that is not an https nfc-controls loader URL", () => {
    for (const bad of [
      "http://example.github.io/nfc-controls/embed/v1.js",
      "https://example.test/x.js",
      "nope",
    ]) {
      const res = checkDist("public", clean, { VITE_NFC_LOADER: bad });
      expect(res.code).toBe(1);
      expect(res.out).toMatch(/VITE_NFC_LOADER must be an https URL/);
    }
    expect(
      checkDist("public", clean, { VITE_NFC_LOADER: "https://example.github.io/nfc-controls/embed/v1.js" })
        .code,
    ).toBe(0);
  });
});

describe("check-dist: the home server is not named in the public build", () => {
  it.each(["on the tailnet only", "Tailscale", "server-pc"])("fails on %s", (words) => {
    const res = checkDist("public", { ...clean, "chunk.js": `const x = ${JSON.stringify(words)};` });
    expect(res.code).toBe(1);
    expect(res.out).toMatch(/the home server is named in/);
  });
});

describe("check-dist: no source maps in the public build", () => {
  // Split so this file never holds the comment itself.
  const comment = "sourceMapping" + "URL=app.js.map";
  it("fails on a .map file, wherever it is", () => {
    const res = checkDist("public", { ...clean, "assets/app.js.map": "{}", "assets/app.css.map": "{}" });
    expect(res.code).toBe(1);
    expect(res.out).toMatch(/source maps in the public build/);
    expect(res.out).toMatch(/app\.js\.map/);
    expect(res.out).toMatch(/app\.css\.map/);
  });

  it.each([
    ["app.js", `console.log(1)\n//# ${comment}`],
    ["app.mjs", `console.log(1)\n//@ ${comment}`],
    ["app.css", `a{color:red}\n/*# ${comment} */`],
  ])("fails on a sourceMappingURL comment in %s", (file, text) => {
    const res = checkDist("public", { ...clean, [file]: text });
    expect(res.code).toBe(1);
    expect(res.out).toMatch(/source maps in the public build/);
  });

  it("leaves the private build's maps alone", () => {
    const res = checkDist("private", { ...clean, "app.js": `1\n//# ${comment}`, "app.js.map": "{}" });
    expect(res.out).not.toMatch(/source maps/);
  });

  it("still finds a private module through the unpublished maps, and refuses to run without them", () => {
    const maps = mkdtempSync(join(tmpdir(), "commons-maps-"));
    const without = checkDist("public", clean, { COMMONS_MAPS_DIR: maps });
    expect(without.code).toBe(1);
    expect(without.out).toMatch(/no source maps in/);
    writeFileSync(join(maps, "app.js.map"), '{"sources":["../src/main.tsx"]}');
    expect(checkDist("public", clean, { COMMONS_MAPS_DIR: maps }).code).toBe(0);
    writeFileSync(join(maps, "app.js.map"), '{"sources":["../src/shell/ops/OpsPanel.tsx"]}');
    const leak = checkDist("public", clean, { COMMONS_MAPS_DIR: maps });
    expect(leak.code).toBe(1);
    expect(leak.out).toMatch(/Ops panel/);
  });
});
