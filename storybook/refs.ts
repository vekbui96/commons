/**
 * The apps in the "Components" library: one Storybook per app, composed into
 * one host (storybook/host) under the private Commons at /components/.
 * scripts/build-components.mjs builds or copies each one into
 * /components/<id>/; the host lists the ones that built (COMPONENTS_REFS).
 *
 * `app` is the feedback area's app id (commons-api accepts kebab-case ids).
 * `dir` is the app's repo, relative to this repo's parent folder, or absolute.
 * Private: none of this is part of the public Pages build.
 */
export interface LibraryRef {
  /** Folder under /components/ and the Storybook ref id. Kebab-case. */
  id: string;
  /** Sidebar group. */
  title: string;
  /** area.app on feedback about its components. */
  app: string;
  /** "self": this repo's own Storybook. Otherwise another repo, built read-only. */
  source: "self" | { dir: string; envDir?: string; copyFirst?: boolean };
}

export const LIBRARY_REFS: readonly LibraryRef[] = [
  { id: "commons", title: "Commons", app: "commons", source: "self" },
  { id: "portfolio", title: "Portfolio", app: "portfolio", source: { dir: "solid-website" } },
  // The live hub runs from its checkout: build a copy of its committed source, never in place.
  {
    id: "ops",
    title: "Ops",
    app: "ops",
    source: { dir: "D:/hub/dashboard", envDir: "COMPONENTS_OPS_DIR", copyFirst: true },
  },
  { id: "cardlens", title: "CardLens", app: "cardlens", source: { dir: "cardlens" } },
  { id: "nfc-controls", title: "NFC controls", app: "nfc-controls", source: { dir: "nfc-controls" } },
  // The consulting desk (private repo vekbui96/consulting): made-up "(sample)" clients only.
  { id: "consulting", title: "Consulting", app: "consulting", source: { dir: "consulting" } },
  // The shared design system (vekbui96/design-system): every ui-* component in every theme.
  { id: "design-system", title: "Design system", app: "design-system", source: { dir: "design-system" } },
];

/** The app id for feedback on a story in a ref (unknown refs and the host's own stories: commons). */
export function appForRef(refId: string | undefined): string {
  return LIBRARY_REFS.find((r) => r.id === refId)?.app ?? "commons";
}
