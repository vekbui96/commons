import { listedApps, type RegisteredApp } from "@/registry/registry";
import { availableTabs } from "@/tabs/registry";
import type { TabDefinition } from "@/tabs/types";
import type { Area } from "./api";

/** The part of Commons that isn't one app: the homepage, header, tabs and app frame. */
export const SHELL_AREA = "commons-shell";
/** Anything else. */
export const OTHER_AREA = "other";

export interface AreaOption {
  value: string;
  label: string;
}

export interface AreaGroup {
  label: string;
  options: AreaOption[];
}

/**
 * The area dropdown: every app in this build (public and private), the panel
 * tabs that aren't apps (Ops, NFC controls, Profiles), then "Commons shell"
 * and "Other". Values are the app or tab ids the API stores as `area.app`.
 */
export function areaGroups(
  apps: readonly RegisteredApp[] = listedApps(),
  tabs: readonly TabDefinition[] = availableTabs(),
): AreaGroup[] {
  const byName = (a: AreaOption, b: AreaOption) => a.label.localeCompare(b.label);
  const app = (visibility: "public" | "private") =>
    apps
      .filter((a) => a.manifest.visibility === visibility)
      .map((a) => ({ value: a.manifest.id, label: a.manifest.name }))
      .sort(byName);
  const taken = new Set([...apps.map((a) => a.manifest.id), SHELL_AREA, OTHER_AREA]);
  const panels = tabs
    .filter((t) => t.kind === "panel" && !taken.has(t.id))
    .map((t) => ({ value: t.id, label: t.label }))
    .sort(byName);
  return [
    { label: "Public apps", options: app("public") },
    { label: "Private apps", options: app("private") },
    { label: "Tabs", options: panels },
    {
      label: "Everything else",
      options: [
        { value: SHELL_AREA, label: "Commons shell (home, header, tabs)" },
        { value: OTHER_AREA, label: "Other" },
      ],
    },
  ].filter((g) => g.options.length > 0);
}

/** The label for an area value, for read-only places. */
export function areaLabel(value: string, groups: readonly AreaGroup[] = areaGroups()): string {
  for (const group of groups) {
    const hit = group.options.find((o) => o.value === value);
    if (hit) return hit.label;
  }
  return value;
}

/**
 * A best guess at the area from a hash route: `#/apps/<id>` is that app,
 * `#/tab/<id>` a panel tab (or the app a page tab shows), the homepage and its
 * app lists are the shell, and anything unknown is "Other".
 */
export function areaFromRoute(
  route: string,
  groups: readonly AreaGroup[] = areaGroups(),
  tabs: readonly TabDefinition[] = availableTabs(),
): Area {
  const known = new Set(groups.flatMap((g) => g.options.map((o) => o.value)));
  const path = route.replace(/^#/, "").split("?")[0] ?? "";
  const pick = (id: string | undefined) => ({ app: id && known.has(id) ? id : OTHER_AREA, part: null });

  const app = /^\/apps\/([a-z0-9-]+)/.exec(path);
  if (app) return pick(app[1]);
  const tab = /^\/tab\/([a-z0-9-]+)/.exec(path);
  if (tab) {
    const def = tabs.find((t) => t.id === tab[1]);
    if (!def || def.kind === "apps") return { app: SHELL_AREA, part: null };
    if (def.kind === "page") return pick(def.app);
    return pick(def.id);
  }
  if (path === "" || path === "/") return { app: SHELL_AREA, part: null };
  return { app: OTHER_AREA, part: null };
}

/**
 * A window's route as the API takes it: the hash (`#/` when empty), without
 * any query, printable ASCII without spaces, at most 500 characters.
 */
export function routeOf(hash: string): string {
  const bare = (hash || "#/").split("?")[0] || "#/";
  const route = bare.startsWith("#") ? bare : `#${bare}`;
  return route.replace(/[^\x21-\x7e]/gu, (c) => encodeURIComponent(c)).slice(0, 500);
}
