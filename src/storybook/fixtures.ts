/**
 * Storybook only: synthetic sample apps and tabs. Made-up names, nothing real.
 */
import type { RegisteredApp } from "@/registry/registry";
import type { AppManifest } from "@/registry/types";
import type { TabDefinition } from "@/tabs/types";

const app = (manifest: AppManifest): RegisteredApp => ({ folder: manifest.id, manifest, load: undefined });

export const SAMPLE_APPS: RegisteredApp[] = [
  app({
    id: "sample-units",
    name: "Unit converter",
    description: "Lengths, weights and temperatures.",
    icon: "U",
    kind: "internal",
    visibility: "public",
  }),
  app({
    id: "sample-site",
    name: "Sample site",
    description: "A link to a site elsewhere.",
    icon: "S",
    tint: "indigo",
    kind: "external",
    url: "https://example.com/",
    visibility: "public",
  }),
  app({
    id: "sample-notes",
    name: "Sample notes",
    description: "A private app (sample).",
    icon: "N",
    tint: "slate",
    kind: "internal",
    visibility: "private",
  }),
  app({
    id: "sample-library",
    name: "Components",
    description: "Every reusable component across my sites, with a feedback button",
    icon: "◫",
    tint: "steel",
    kind: "external",
    url: "https://example.com/components/",
    visibility: "private",
  }),
];

const tab = (t: Omit<TabDefinition & { kind: "apps" }, "kind">): TabDefinition => ({ ...t, kind: "apps" });

export const SAMPLE_TABS: TabDefinition[] = [
  tab({
    id: "public",
    label: "Public",
    icon: "globe",
    order: 10,
    visibility: "public",
    filter: { appVisibility: "public" },
  }),
  tab({
    id: "private",
    label: "Private",
    icon: "lock",
    order: 20,
    visibility: "private",
    filter: { appVisibility: "private" },
  }),
  {
    id: "sample-link",
    label: "Sample link",
    icon: "link",
    order: 30,
    visibility: "public",
    kind: "link",
    url: "https://example.com/",
  },
  {
    id: "sample-panel",
    label: "Sample panel",
    icon: "pulse",
    order: 40,
    visibility: "private",
    kind: "panel",
    load: async () => ({ default: () => null }),
  },
  {
    id: "sample-people",
    label: "People",
    icon: "people",
    order: 50,
    visibility: "private",
    kind: "panel",
    load: async () => ({ default: () => null }),
  },
];
