import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Plugin } from "vite";

/**
 * Source maps never go into a public build: they carry the full source, comments
 * included. scripts/check-dist.mjs still needs them, because a map's file list is
 * the surest sign that a private module got into the bundle. So the public build
 * makes them "hidden" (no sourceMappingURL comment) and this plugin moves them out
 * of dist/ into dist-maps/, which is git-ignored and never uploaded.
 *
 * The private build keeps its maps next to its files, as before.
 */
export const MAPS_DIR = "dist-maps";

export function keepMapsOutOfDist(mapsDir: string): Plugin {
  return {
    name: "commons:keep-maps-out-of-dist",
    apply: "build",
    enforce: "post",
    buildStart() {
      rmSync(mapsDir, { recursive: true, force: true });
    },
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        for (const [fileName, file] of Object.entries(bundle)) {
          if (!fileName.endsWith(".map") || file.type !== "asset") continue;
          const to = join(mapsDir, fileName);
          mkdirSync(dirname(to), { recursive: true });
          writeFileSync(to, file.source);
          delete bundle[fileName];
        }
      },
    },
  };
}
