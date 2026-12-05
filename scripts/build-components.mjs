// @ts-check
/**
 * Builds the private "Components" library into storybook-static/components/:
 *
 *   components/            the composition host (storybook/host): one sidebar, grouped by app
 *   components/commons/    this repo's Storybook (.storybook, src/**\/*.stories.tsx)
 *   components/<id>/       each other app's Storybook (storybook/refs.ts), built read-only
 *
 * Other repos: runs `npm run build-storybook` there (output: their gitignored
 * storybook-static/) and copies the result. A ref with `copyFirst` (the Ops
 * dashboard: the live hub runs from its checkout) is built from a temporary
 * copy of the repo's committed HEAD, never in place. A ref that is missing or
 * fails to build is skipped and logged; the host leaves it disabled.
 *
 * scripts/deploy-private.ps1 runs this and serves the result at /components/ on
 * the private Commons (tailnet only). Never part of the Pages build.
 * PowerShell only (never Git Bash). Needs Node 22.18+ (imports a .ts file).
 *
 *   node scripts/build-components.mjs [--only commons,portfolio]
 */
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LIBRARY_REFS } from "../storybook/refs.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(ROOT, "storybook-static", "components");
const HOST_OUT = join(ROOT, "storybook-static", "host");
const WIN = process.platform === "win32";
// The public site files some Storybooks carry along from their app's public/ folder.
const SITE_FILES = /^(404\.html|robots\.txt|sitemap\.xml|og-image\..+|.+\.pdf)$/i;

if (process.env.MSYSTEM) {
  console.error("Run this from PowerShell, not Git Bash: MSYS rewrites path-like values.");
  process.exit(2);
}

const onlyArg = process.argv.indexOf("--only");
const only = onlyArg > 0 ? new Set((process.argv[onlyArg + 1] ?? "").split(",")) : null;

/** @param {string} cmd @param {string[]} args @param {{cwd: string, env?: NodeJS.ProcessEnv}} opts */
function run(cmd, args, { cwd, env }) {
  const res = spawnSync(cmd, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: "inherit",
    shell: WIN && cmd === "npm",
  });
  return res.status === 0;
}

/** @param {string} cmd @param {string[]} args @param {string} cwd */
function capture(cmd, args, cwd) {
  const res = spawnSync(cmd, args, { cwd, encoding: "utf8", shell: false });
  return res.status === 0 ? res.stdout.trim() : null;
}

const storybookBin = join(ROOT, "node_modules", "storybook", "dist", "bin", "dispatcher.js");
/** @param {string} config @param {string} out @param {NodeJS.ProcessEnv} env */
const storybookBuild = (config, out, env) =>
  run(process.execPath, [storybookBin, "build", "-c", config, "-o", out, "--quiet", "--disable-telemetry"], {
    cwd: ROOT,
    env,
  });

/** Copies a built Storybook, leaving out the app's own public site files. */
function copyStatic(/** @type {string} */ from, /** @type {string} */ to) {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    if (SITE_FILES.test(name)) continue;
    cpSync(join(from, name), join(to, name), { recursive: true });
  }
}

/** A temporary copy of a repo's committed HEAD (git archive), plus the path of `dir` inside it. */
function committedCopy(/** @type {string} */ dir) {
  const top = capture("git", ["-C", dir, "rev-parse", "--show-toplevel"], dir);
  if (!top) throw new Error(`${dir} is not in a git repository`);
  const temp = mkdtempSync(join(tmpdir(), "components-"));
  const tar = join(temp, "src.tar");
  const tree = join(temp, "repo");
  mkdirSync(tree);
  if (!run("git", ["-C", top, "archive", "--format=tar", "-o", tar, "HEAD"], { cwd: top }))
    throw new Error("git archive failed");
  if (!run("tar", ["-xf", tar, "-C", tree], { cwd: temp })) throw new Error("tar failed");
  return { temp, dir: join(tree, relative(resolve(top), resolve(dir))) };
}

/**
 * The host's manager asks each ref for index.json, stories.json and metadata.json;
 * Storybook 10 only writes index.json. Small stand-ins keep the console free of 404s.
 */
function stubProbes(/** @type {string} */ out) {
  if (!existsSync(join(out, "stories.json"))) cpSync(join(out, "index.json"), join(out, "stories.json"));
  if (!existsSync(join(out, "metadata.json"))) writeFileSync(join(out, "metadata.json"), "{}\n");
}

/** @type {{id: string, status: "built" | "skipped", why?: string}[]} */
const log = [];
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const ref of LIBRARY_REFS) {
  if (only && !only.has(ref.id)) continue;
  const out = join(OUT, ref.id);
  console.log(`\n== ${ref.title} (${ref.id})`);
  try {
    if (ref.source === "self") {
      // The private target: SiteMark, areas and private apps as on the private site.
      if (!storybookBuild(join(ROOT, ".storybook"), out, { COMMONS_TARGET: "private" }))
        throw new Error("storybook build failed");
    } else {
      const configured = (ref.source.envDir && process.env[ref.source.envDir]) || ref.source.dir;
      const dir = isAbsolute(configured) ? configured : resolve(ROOT, "..", configured);
      const pkgPath = join(dir, "package.json");
      if (!existsSync(pkgPath)) throw new Error(`no package.json at ${dir}`);
      const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
      if (!pkg.scripts?.["build-storybook"]) throw new Error("no build-storybook script yet");
      let buildDir = dir;
      let temp = null;
      if (ref.source.copyFirst) {
        ({ temp, dir: buildDir } = committedCopy(dir));
        const copied = JSON.parse(readFileSync(join(buildDir, "package.json"), "utf8"));
        if (!copied.scripts?.["build-storybook"]) throw new Error("build-storybook is not committed yet");
        if (!run("npm", ["ci", "--no-audit", "--no-fund"], { cwd: buildDir }))
          throw new Error("npm ci failed");
      }
      try {
        if (!run("npm", ["run", "build-storybook"], { cwd: buildDir }))
          throw new Error("build-storybook failed");
        const built = join(buildDir, "storybook-static");
        if (!existsSync(join(built, "index.json"))) throw new Error("storybook-static/index.json is missing");
        copyStatic(built, out);
      } finally {
        if (temp) rmSync(temp, { recursive: true, force: true });
      }
    }
    if (!existsSync(join(out, "index.json"))) throw new Error("no index.json in the output");
    stubProbes(out);
    log.push({ id: ref.id, status: "built" });
  } catch (err) {
    rmSync(out, { recursive: true, force: true });
    const why = err instanceof Error ? err.message : String(err);
    console.warn(`!! skipped ${ref.id}: ${why}`);
    log.push({ id: ref.id, status: "skipped", why });
  }
}

const built = log.filter((l) => l.status === "built").map((l) => l.id);
if (!built.includes("commons")) {
  console.error("The Commons Storybook did not build; not building the host.");
  process.exit(1);
}

console.log(`\n== Components host (refs: ${built.join(", ")})`);
rmSync(HOST_OUT, { recursive: true, force: true });
if (!storybookBuild(join(ROOT, "storybook", "host"), HOST_OUT, { COMPONENTS_REFS: built.join(",") })) {
  console.error("The host Storybook did not build.");
  process.exit(1);
}
for (const name of readdirSync(HOST_OUT)) {
  if (LIBRARY_REFS.some((r) => r.id === name))
    throw new Error(`host output would overwrite ref folder ${name}`);
  cpSync(join(HOST_OUT, name), join(OUT, name), { recursive: true });
}
writeFileSync(
  join(OUT, "build.json"),
  JSON.stringify({ builtAt: new Date().toISOString(), refs: log }, null, 2),
);

console.log("\nComponents library:");
for (const l of log)
  console.log(`  ${l.status === "built" ? "built  " : "skipped"} ${l.id}${l.why ? ` (${l.why})` : ""}`);
console.log(`Output: ${relative(ROOT, OUT)}`);
