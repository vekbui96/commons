// Headless load check of the ops hub dashboard build (<ops-hub> custom element), for the Commons loop's hub-ui
// target (hooks-hubui.ps1). The hub has no browser test dependency, so this uses the dashboard's own jsdom (the
// one its vitest suite runs on): it imports the BUILT bundle through dist/embed/v1.js exactly as the private Commons
// Ops tab does, defines the element, mounts it with every request answered 404 (no live data, no network), and
// checks that it rendered real content into its shadow root with no uncaught error.
// Loop-owned (not a kit file).
//
// usage: node hubui-load.mjs <dashboardDirWithNodeModules> <distDir> [expectString|-] [absentString|-]
// exit 0 = rendered (and expectString, when given, is in a built file), 1 = did not, 2 = could not run (no jsdom)
/* global process, console, setTimeout */
import { createRequire } from "node:module";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [dashDir, distDir, expectArg, absentArg] = process.argv.slice(2);
const expect = expectArg && expectArg !== "-" ? expectArg : ""; // "-" = none (PowerShell 5.1 drops empty arguments)
const absent = absentArg && absentArg !== "-" ? absentArg : "";
if (!dashDir || !distDir) {
  console.error("usage: node hubui-load.mjs <dashboardDir> <distDir> [expectString]");
  process.exit(2);
}
const out = (o) => console.log(JSON.stringify(o));
let JSDOM;
try {
  ({ JSDOM } = createRequire(path.join(dashDir, "package.json"))("jsdom"));
} catch {
  console.error("jsdom not installed in", dashDir);
  process.exit(2);
}
const loader = path.join(distDir, "embed", "v1.js");
if (!existsSync(loader)) {
  out({ ok: false, why: "dist/embed/v1.js missing" });
  process.exit(1);
}
const m = /export \* from '\.\.\/(assets\/ops-hub-[A-Za-z0-9_-]+\.js)';/.exec(readFileSync(loader, "utf8"));
if (!m || !existsSync(path.join(distDir, m[1]))) {
  out({ ok: false, why: "embed/v1.js does not re-export an existing hashed bundle" });
  process.exit(1);
}

// expectString must be in a built .js/.css/.html file (screens are split into chunks); absentString in none
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const texts = walk(distDir).filter((f) => /\.(js|css|html)$/.test(f)).map((f) => readFileSync(f, "utf8"));
const expectFound = expect ? texts.some((t) => t.includes(expect)) : null;
const absentHit = absent ? texts.some((t) => t.includes(absent)) : null;

const errors = [];
const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", { url: "https://hub.invalid/", pretendToBeVisual: true });
const w = dom.window;
w.addEventListener("error", (e) => errors.push(String(e.error || e.message)));
w.matchMedia = w.matchMedia || ((q) => ({ matches: false, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }));
class RO { observe() {} unobserve() {} disconnect() {} }
w.ResizeObserver = w.ResizeObserver || RO;
w.IntersectionObserver = w.IntersectionObserver || RO;
w.fetch = async () => new Response("{}", { status: 404, headers: { "Content-Type": "application/json" } });
for (const k of Object.getOwnPropertyNames(w)) {
  if (k in globalThis || k === "undefined") continue;
  try { globalThis[k] = w[k]; } catch { /* read-only global */ }
}
for (const k of ["window", "document", "navigator", "location", "HTMLElement", "customElements", "Node", "Event", "CustomEvent", "MutationObserver", "ResizeObserver", "IntersectionObserver", "matchMedia", "localStorage", "sessionStorage", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "CSSStyleSheet", "ShadowRoot", "DocumentFragment", "Element", "HTMLStyleElement"]) {
  try { globalThis[k] = k === "window" ? w : w[k]; } catch { /* read-only global */ }
}
globalThis.fetch = w.fetch;
process.on("unhandledRejection", (e) => errors.push("unhandled: " + String(e && e.message ? e.message : e)));

const killer = setTimeout(() => { out({ ok: false, why: "timed out after 60 s" }); process.exit(1); }, 60000);
try {
  const mod = await import(pathToFileURL(loader).href);
  for (const n of ["mount", "define"]) if (typeof mod[n] !== "function") throw new Error(`the bundle does not export ${n}()`);
  mod.define();
  const el = w.document.createElement("ops-hub");
  el.setAttribute("api-base", "api");
  w.document.body.appendChild(el);
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 100));
    const r = el.shadowRoot;
    if (r && r.childElementCount > 0 && (r.textContent || "").trim().length > 10) break;
  }
  const r = el.shadowRoot;
  const info = { defined: !!w.customElements.get("ops-hub"), shadow: !!r, rootChildren: r ? r.childElementCount : -1, textLength: r ? (r.textContent || "").trim().length : 0 };
  const ok = info.defined && info.shadow && info.rootChildren > 0 && info.textLength > 10 && errors.length === 0 && expectFound !== false && absentHit !== true;
  out({ ok, ...info, bundle: m[1], expectFound, absentHit, errors: errors.slice(0, 5) });
  process.exitCode = ok ? 0 : 1;
} catch (e) {
  out({ ok: false, why: "load failed: " + (e && e.message ? e.message : String(e)), errors: errors.slice(0, 5) });
  process.exitCode = 1;
} finally {
  clearTimeout(killer);
  setTimeout(() => process.exit(process.exitCode ?? 1), 50);
}
