import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
import { excludePrivateApps, excludePrivateTabs, resolveBase, resolveTarget } from "./build/target";
import { keepMapsOutOfDist, MAPS_DIR } from "./build/sourcemaps";

// The Commons API (vekbui96/commons-api, default port 8790). Dev convenience
// only: production calls go through src/api/client.ts with VITE_COMMONS_API.
const API_TARGET = process.env.VITE_SERVER_TARGET ?? "http://localhost:8790";

// The Ops tab loads the ops hub from /ops/ on its own origin (docs/ops-hub-contract.md).
// Dev only, both optional: COMMONS_OPS_TARGET serves /ops/ (e.g. a local
// `npx serve` of the hub's dashboard/dist), COMMONS_OPS_API_TARGET /ops/api.
// Unset, the tab just says the hub isn't answering. Never a tailnet host here.
const OPS_TARGET = process.env.COMMONS_OPS_TARGET;
const OPS_API_TARGET = process.env.COMMONS_OPS_API_TARGET;

// COMMONS_TARGET=public|private (default public): see build/target.ts.
const TARGET = resolveTarget(process.env.COMMONS_TARGET);
const APPS_DIR = fileURLToPath(new URL("./src/apps", import.meta.url));
const TAB_DEFS_DIR = fileURLToPath(new URL("./src/tabs/defs", import.meta.url));
const MAPS = fileURLToPath(new URL(`./${MAPS_DIR}`, import.meta.url));

export default defineConfig(({ command, isPreview }) => ({
  // Public builds default to https://vekbui96.github.io/commons/ (the live site,
  // https://common-v.com/, is built with VITE_BASE="./"); the
  // private build from the root of its tailnet-only host. The default is baked
  // in (not passed via env) so a build from any shell gets it right; VITE_BASE
  // overrides it for other hosts, e.g. "/" for a custom domain root
  // (docs/custom-domain-runbook.md). Routing is by hash, so only assets care.
  base: resolveBase(process.env.VITE_BASE, TARGET, command === "build" || isPreview === true),
  define: {
    "import.meta.env.COMMONS_TARGET": JSON.stringify(TARGET),
    // Where the public runner loads <nfc-controls> from. "" = the same origin's
    // /nfc-controls/embed/v1.js (github.io, where nfc-controls is a sibling
    // project site). On a custom domain: the full github.io URL of that loader.
    "import.meta.env.VITE_NFC_LOADER": JSON.stringify(process.env.VITE_NFC_LOADER ?? ""),
    // The public site's address, for links the private build hands out
    // (profile links). "" = https://vekbui96.github.io/commons/ (redirects to
    // https://common-v.com/); run deploy:private with VITE_PUBLIC_SITE=https://common-v.com/.
    "import.meta.env.VITE_PUBLIC_SITE": JSON.stringify(process.env.VITE_PUBLIC_SITE ?? ""),
    // Public NFC tags (src/shell/nfc/config.ts). Always a string literal, so
    // `if (import.meta.env.VITE_NFC_GATEWAY)` folds away when it's unset.
    "import.meta.env.VITE_NFC_GATEWAY": JSON.stringify(process.env.VITE_NFC_GATEWAY ?? ""),
    "import.meta.env.VITE_NFC_FALLBACK": JSON.stringify(process.env.VITE_NFC_FALLBACK ?? ""),
  },
  // Tests always see every app and tab (so every one is validated); builds and
  // the dev server for the public target never see private ones.
  plugins: [
    react(),
    ...(process.env.VITEST
      ? []
      : [excludePrivateApps(TARGET, APPS_DIR), excludePrivateTabs(TARGET, TAB_DEFS_DIR)]),
    ...(TARGET === "public" ? [keepMapsOutOfDist(MAPS)] : []),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    port: Number(process.env.VITE_DEV_PORT ?? 5180),
    strictPort: true,
    proxy: {
      "/api": { target: API_TARGET, changeOrigin: true },
      // More specific first: /ops/api before /ops.
      ...(OPS_API_TARGET
        ? {
            "/ops/api": {
              target: OPS_API_TARGET,
              changeOrigin: true,
              rewrite: (p: string) => p.slice(8) || "/",
            },
          }
        : {}),
      ...(OPS_TARGET
        ? { "/ops": { target: OPS_TARGET, changeOrigin: true, rewrite: (p: string) => p.slice(4) || "/" } }
        : {}),
    },
  },
  build: {
    target: "es2022",
    // Public: made for check-dist only, never published (build/sourcemaps.ts).
    sourcemap: TARGET === "public" ? "hidden" : true,
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: true,
    include: ["src/**/*.{test,spec}.{ts,tsx}", "build/**/*.test.ts", "storybook/**/*.test.ts"],
  },
}));
