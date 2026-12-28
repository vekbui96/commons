// @ts-check
/**
 * Checks a built dist/ against its target (build/target.ts):
 *
 *   node scripts/check-dist.mjs public    no private app's id or name, and no private
 *                                         tab definition, anywhere in dist/; and no
 *                                         source map (they stay in dist-maps/)
 *   node scripts/check-dist.mjs private   every private app and tab is in dist/ (the switch works)
 *
 * CI and the Pages deploy run the public check after `npm run build`;
 * scripts/deploy-private.ps1 runs the private one before copying.
 * Needs Node 22.18+ (imports build/target.ts with native type stripping).
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { privateAppFolders, privateTabIds, resolveBase, resolveTarget } from "../build/target.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
// COMMONS_DIST_DIR: another folder to check (tests use a temporary one).
const DIST = process.env.COMMONS_DIST_DIR || join(ROOT, "dist");
// The public build's source maps, kept out of dist/ (build/sourcemaps.ts) but still
// searched here: their file lists are the surest sign of a private module.
const MAPS = process.env.COMMONS_DIST_DIR ? process.env.COMMONS_MAPS_DIR : join(ROOT, "dist-maps");
const APPS = join(ROOT, "src", "apps");
const TAB_DEFS = join(ROOT, "src", "tabs", "defs");
const target = resolveTarget(process.argv[2]);

/** @param {string} dir @returns {string[]} */
function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

const distFiles = files(DIST).filter((f) => /\.(html|js|css|map|json|txt|svg)$/.test(f));
const mapFiles =
  target === "public" && MAPS && existsSync(MAPS) ? files(MAPS).filter((f) => f.endsWith(".map")) : [];
const contents = [...distFiles, ...mapFiles].map((f) => ({
  file: relative(ROOT, f),
  text: readFileSync(f, "utf8"),
}));

const privateApps = privateAppFolders(APPS).map((folder) => {
  const source = readFileSync(join(APPS, folder, "manifest.ts"), "utf8");
  const name = /\bname\s*:\s*"([^"]+)"/.exec(source)?.[1];
  const description = /\bdescription\s*:\s*"([^"]+)"/.exec(source)?.[1];
  // A one-word name ("Components") is an ordinary word in any bundle: search its description instead.
  const plainWord = name !== undefined && /^[A-Z][a-z]+$/.test(name);
  // Likewise a one-word id ("plans"): as a quoted string it is any bundle's variable name
  // in a sourcemap. Its folder path and description still find it.
  const plainId = /^[a-z]+$/.test(folder);
  const needles = [
    `apps/${folder}/`,
    ...(plainId ? [] : [`"${folder}"`]),
    ...(name && !plainWord ? [name] : []),
  ];
  if ((plainWord || plainId) && description) needles.push(description);
  return { what: `app "${folder}"`, needles };
});

// A tab's id and label are ordinary words ("private", "Private") that appear in
// any bundle, so tabs are found by their file: the registry glob key
// ("./defs/<id>.ts") and the sourcemap path both contain "defs/<id>.ts".
const privateTabs = privateTabIds(TAB_DEFS).map((id) => ({
  what: `tab "${id}"`,
  needles: [`defs/${id}.ts`],
}));

// The Ops tab (src/shell/ops/) mounts the ops hub from paths on the private
// origin. Its module and those paths belong to the private build only.
const opsHub = [
  { what: "Ops panel (shell/ops/OpsPanel)", needles: ["shell/ops/OpsPanel"] },
  { what: "ops hub loader path (/ops/embed/)", needles: ["/ops/embed/"] },
  { what: "ops hub API path (/ops/api)", needles: ["/ops/api"] },
  {
    what: "Ops badge poller (shell/ops/background, fetchCount)",
    needles: ["shell/ops/background", "fetchCount"],
  },
];

// NFC controls (src/shell/nfc/, docs/nfc-controls-contract.md). The editor tab
// and its private paths belong to the private build only.
const nfcPrivate = [
  { what: "NFC editor panel (shell/nfc/NfcPanel)", needles: ["shell/nfc/NfcPanel"] },
  { what: "NFC private loader path (/nfc/embed/)", needles: ["/nfc/embed/"] },
  { what: "NFC private API path (/api/apps/nfc-controls)", needles: ["/api/apps/nfc-controls"] },
];

// The Consulting tab (src/shell/consulting/, docs/consulting-desk-contract.md) mounts
// the private <consulting-desk> from paths on the private origin. Private build only.
const consultingDesk = [
  {
    what: "Consulting panel (shell/consulting/ConsultingPanel)",
    needles: ["shell/consulting/ConsultingPanel"],
  },
  { what: "consulting desk loader path (/consulting/embed/)", needles: ["/consulting/embed/"] },
  { what: "Consulting badge poller (shell/consulting/background)", needles: ["shell/consulting/background"] },
];

// Resume tailor's saved-jobs screens (src/apps/resume-tailor/private-ai/): a
// private-only folder inside a public app, loaded only when COMMONS_TARGET is
// private. Its module path, its API prefix and its main label stay out of Pages.
const resumeTailorPrivate = [
  { what: "resume tailor private module (resume-tailor/private-ai)", needles: ["resume-tailor/private-ai"] },
  { what: "resume tailor API path (/api/apps/resume-tailor/)", needles: ["/api/apps/resume-tailor/"] },
  { what: 'resume tailor label ("Rewrite with AI")', needles: ["Rewrite with AI"] },
];

// Consulting (its tab's config.ts), Plans and To do (their apps' api.ts): their API prefixes
// are checked too, so a copy into shared code is caught. All keep the prefix as a
// literal so it survives minification.
const privateAppApis = [
  { what: "consulting API path (/api/apps/consulting/)", needles: ["/api/apps/consulting/"] },
  { what: "plans API path (/api/apps/plans/)", needles: ["/api/apps/plans/"] },
  { what: "to-do API path (/api/apps/todo/)", needles: ["/api/apps/todo/"] },
  { what: "to-do storage key (commons-todo-unsaved)", needles: ["commons-todo-unsaved"] },
  {
    what: "to-do card (Today's list, and what's left over)",
    needles: ["Today's list, and what's left over"],
  },
];

// The loops inbox (src/apps/loops-queue/Inbox.tsx): already covered by its private
// app, but its labels are checked by name too so a copy into shared code is caught.
const loopsInbox = [
  { what: 'loops inbox label ("Nothing waiting on you")', needles: ["Nothing waiting on you"] },
  { what: 'loops auto-approve countdown ("unless you hold it")', needles: ["unless you hold it"] },
  { what: 'loops approval tag ("auto (no objection)")', needles: ["auto (no objection)"] },
];

// Live feedback (src/shell/feedback/): the header button, toolbar, capture
// library and review form. Private build only; main.tsx imports it behind the
// build-time private literal, so none of it may reach Pages.
const liveFeedback = [
  { what: "feedback toolbar module (shell/feedback/FeedbackRoot)", needles: ["shell/feedback/FeedbackRoot"] },
  { what: "feedback capture module (shell/feedback/capture)", needles: ["shell/feedback/capture"] },
  { what: 'feedback button label ("Live feedback")', needles: ["Live feedback"] },
  { what: "screenshot library (modern-screenshot)", needles: ["modern-screenshot"] },
  // "Propose an app" (src/shell/feedback/proposal/): the dashed homepage row and its form.
  { what: "app proposal module (shell/feedback/proposal)", needles: ["shell/feedback/proposal"] },
  {
    what: 'app proposal row ("Propose a private app")',
    needles: ["Propose a private app", "Propose a public app"],
  },
  {
    what: 'app proposal confirmation ("Claude will write a plan")',
    needles: ["Claude will write a plan for you to approve"],
  },
];

// Home controls (src/apps/home/, docs/api-contract.md "home"): already covered by its
// private app (folder path + description), but its hub wording is checked by name too,
// so a copy into shared code is caught. Never in public Commons.
const homeControls = [
  { what: "home hub banner (Home Assistant isn't answering)", needles: ["Home Assistant isn't answering"] },
  { what: "home auth banner (refused the server's token)", needles: ["refused the server's token"] },
];

// The private homepage (src/shell/hand/): "waiting on you", Find, All and the private apps' cards.
// Its code, words and storage key belong to the private build only. The card styles and
// the public apps' art and words are shared (src/shell/cards/); the public homepage is src/shell/guest/.
const handHome = [
  { what: "hand homepage module (shell/hand/)", needles: ["shell/hand/"] },
  { what: 'hand homepage headline ("Nothing is waiting on you")', needles: ["Nothing is waiting on you"] },
  {
    what: "hand homepage headline (\"Can't tell what's waiting\")",
    needles: ["Can't tell what's waiting"],
  },
  { what: "hand homepage storage key (commons-hand)", needles: ["commons-hand"] },
  {
    what: "private cards (tab-consulting, the desk companion)",
    needles: ["tab-consulting", "The desk companion and its notes"],
  },
];

const items = [
  ...privateApps,
  ...handHome,
  ...homeControls,
  ...liveFeedback,
  ...privateTabs,
  ...opsHub,
  ...nfcPrivate,
  ...consultingDesk,
  ...resumeTailorPrivate,
  ...loopsInbox,
  ...privateAppApis,
];
if (items.length === 0) {
  console.log(`check-dist (${target}): no private apps or tabs in src/; nothing to check.`);
  process.exit(0);
}

const problems = [];
for (const item of items) {
  const hits = contents.flatMap(({ file, text }) =>
    item.needles.filter((needle) => text.includes(needle)).map((needle) => `${file} contains ${needle}`),
  );
  if (target === "public" && hits.length > 0) {
    problems.push(`private ${item.what} leaked into the public build:\n  ${hits.join("\n  ")}`);
  }
  if (target === "private" && hits.length === 0) {
    problems.push(`private ${item.what} is missing from the private build`);
  }
}

// Source maps (public): the maps and any comment pointing at one publish the whole
// source, comments included. Any file type, so nothing slips past the list above.
if (target === "public") {
  const published = files(DIST).filter((f) => {
    if (f.endsWith(".map")) return true;
    return /\.(html|js|mjs|css)$/.test(f) && /[#@]\s*sourceMappingURL\s*=/.test(readFileSync(f, "utf8"));
  });
  if (published.length > 0)
    problems.push(
      `source maps in the public build (a .map file or a sourceMappingURL):\n  ${published.map((f) => relative(DIST, f)).join("\n  ")}`,
    );
  // Without the maps the module checks above would pass on anything minified.
  if (MAPS && mapFiles.length === 0)
    problems.push(
      `no source maps in ${MAPS}: build with "npm run build" first (the private-app checks read them)`,
    );
}

// The published files never name the home server or its network. The unpublished maps may: they hold comments.
if (target === "public") {
  let gatewayHost = "";
  try {
    gatewayHost = new URL(process.env.VITE_NFC_GATEWAY ?? "").host; // the one such name allowed, see below
  } catch {
    // No gateway in this build.
  }
  const named = distFiles.filter((f) => {
    const text = readFileSync(f, "utf8");
    return /tailnet|tailscale|server-pc/i.test(gatewayHost ? text.split(gatewayHost).join("") : text);
  });
  if (named.length > 0)
    problems.push(`the home server is named in:\n  ${named.map((f) => relative(DIST, f)).join("\n  ")}`);
}

// Public NFC tags: the runner route exists in the public build only when it was
// built with VITE_NFC_GATEWAY (read here from the same env). That gateway's exact
// origin is the ONE tailnet-named host allowed in the public bundle; no wildcard.
const gateway = (process.env.VITE_NFC_GATEWAY ?? "").trim();
let gatewayOrigin = "";
if (gateway) {
  try {
    const url = new URL(gateway);
    if (url.protocol !== "https:") throw new Error("not https");
    gatewayOrigin = url.origin;
  } catch {
    problems.push(`VITE_NFC_GATEWAY is not an https URL: ${JSON.stringify(gateway)}`);
  }
}
const runnerHits = contents
  .filter(({ text }) => text.includes("shell/nfc/NfcRunnerRoute"))
  .map(({ file }) => file);
const publicLoaderHits = contents
  .filter(({ text }) => text.includes("/nfc-controls/embed/v1.js"))
  .map(({ file }) => file);
// VITE_NFC_LOADER (custom domain): an https URL ending in the loader path, else the
// build quietly falls back to the same-origin path, which 404s off github.io.
const loaderSetting = (process.env.VITE_NFC_LOADER ?? "").trim();
if (target === "public" && loaderSetting) {
  let ok = false;
  try {
    const url = new URL(loaderSetting);
    ok = url.protocol === "https:" && url.pathname.endsWith("/nfc-controls/embed/v1.js") && !url.search;
  } catch {
    ok = false;
  }
  if (!ok)
    problems.push(
      `VITE_NFC_LOADER must be an https URL ending in /nfc-controls/embed/v1.js: ${JSON.stringify(loaderSetting)}`,
    );
  else if (gateway && !contents.some(({ text }) => text.includes(loaderSetting)))
    problems.push(`VITE_NFC_LOADER is set but ${loaderSetting} is not in the build`);
}

// The base path (VITE_BASE, default /commons/ for the public build): index.html must
// load its assets from it, or every asset 404s (a blank page that still returns 200).
// Read with the same env as the build (vite.config.ts uses resolveBase too).
{
  const base = resolveBase(process.env.VITE_BASE, target, true);
  const indexPath = join(DIST, "index.html");
  const indexText = existsSync(indexPath) ? readFileSync(indexPath, "utf8") : "";
  const used = /src="([^"]*?)assets\//.exec(indexText)?.[1];
  if (used !== undefined && used !== base)
    problems.push(
      `index.html loads its assets from ${used} but the base is ${base} (VITE_BASE=${JSON.stringify(process.env.VITE_BASE ?? "")})`,
    );
}

if (target === "public" && gateway) {
  if (runnerHits.length === 0) problems.push("VITE_NFC_GATEWAY is set but the #/t/ runner route is missing");
  if (publicLoaderHits.length === 0)
    problems.push("VITE_NFC_GATEWAY is set but the public NFC loader path is missing");
} else if (runnerHits.length + publicLoaderHits.length > 0) {
  problems.push(
    `the public NFC runner is in a build without a gateway (or in the private build):\n  ${[...runnerHits, ...publicLoaderHits].join("\n  ")}`,
  );
}

// The component library (Storybook, scripts/build-components.mjs) is served only
// next to the private build, at /components/. Public only: no trace of it in dist/.
if (target === "public") {
  const libraryFiles = files(DIST)
    .map((f) => relative(DIST, f).split("\\").join("/"))
    .filter((f) => /^components\//.test(f) || /(^|\/)(sb-manager|sb-addons|sb-preview)\//.test(f));
  if (libraryFiles.length > 0)
    problems.push(
      `component library files in the public build:\n  ${libraryFiles.slice(0, 10).join("\n  ")}`,
    );
  for (const [label, needle] of [
    ["feedback addon id (commons-feedback-addon)", "commons-feedback-addon"],
    ["feedback addon module (storybook/feedback)", "storybook/feedback"],
    [
      "Components row text (Every reusable component across my sites)",
      "Every reusable component across my sites",
    ],
  ]) {
    const hits = contents.filter(({ text }) => text.includes(needle)).map(({ file }) => file);
    if (hits.length > 0)
      problems.push(`private component library ${label} in the public build:\n  ${hits.join("\n  ")}`);
  }
}

// Public only: no tailnet host (except that exact gateway origin), no hub
// dashboard port and no private Commons port anywhere in dist/.
if (target === "public") {
  for (const [label, pattern] of [
    ["a tailnet host (.ts.net)", /\.ts\.net/],
    ["the ops hub port (:8444)", /:8444\b/],
    ["the private Commons port (:8445)", /:8445\b/],
  ]) {
    const hits = contents
      .filter(({ text }) => pattern.test(gatewayOrigin ? text.split(gatewayOrigin).join("") : text))
      .map(({ file }) => file);
    if (hits.length > 0) problems.push(`${label} in the public build:\n  ${hits.join("\n  ")}`);
  }
}

if (problems.length > 0) {
  console.error(`check-dist (${target}) FAILED\n${problems.join("\n")}`);
  process.exit(1);
}
const names = items.map((i) => i.what).join(", ");
console.log(
  target === "public"
    ? `check-dist (public): ${distFiles.length} files (and ${mapFiles.length} unpublished source maps), no trace of private ${names}.`
    : `check-dist (private): present: ${names}.`,
);
