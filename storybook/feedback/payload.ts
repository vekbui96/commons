/**
 * What one "Give feedback" submission sends: a normal feedback item
 * (docs/api-contract.md, `feedback`) about one story. Pure, so it is tested.
 */
import { appForRef } from "../refs.ts";

/** The contract's caps (the same as src/shell/feedback/api.ts LIMITS). */
export const LIMITS = { note: 4000, areaPart: 120, route: 500, screenshotBytes: 4 * 1024 * 1024 };

/** Narrower than this is a phone (the same cut as Live feedback's Mobile check). */
export const PHONE_MAX = 640;

export type Viewport = "desktop" | "mobile";

export interface ItemInput {
  note: string;
  area: { app: string; part: string | null };
  route: string;
  viewport: Viewport;
}

export interface StoryRef {
  /** The story id inside its own Storybook, e.g. "ui-button--primary". */
  id: string;
  /** The story's title, e.g. "UI/Button". */
  title: string;
  /** The ref it came from (undefined for the host's own stories). */
  refId?: string;
}

/** The component name: the last part of the story title ("UI/Button" -> "Button"). */
export function componentName(title: string): string {
  const parts = title
    .split("/")
    .map((p) => p.trim())
    .filter(Boolean);
  return parts[parts.length - 1] ?? title;
}

/** "component: <Name> (<story id>)", at most 120 characters (the name is cut first). */
export function partFor(story: StoryRef): string {
  const tail = ` (${story.id})`;
  const name = componentName(story.title);
  const full = `component: ${name}${tail}`;
  if (full.length <= LIMITS.areaPart) return full;
  const room = LIMITS.areaPart - "component: ".length - tail.length;
  if (room >= 8) return `component: ${name.slice(0, room - 1)}…${tail}`;
  return full.slice(0, LIMITS.areaPart);
}

/** The story URL path as the API takes it: printable ASCII, no spaces, at most 500 characters. */
export function routeFor(pathname: string, search: string): string {
  const raw = `${pathname || "/"}${search}`;
  return raw.replace(/[^\x21-\x7e]/gu, (c) => encodeURIComponent(c)).slice(0, LIMITS.route);
}

export function viewportFor(width: number): Viewport {
  return width > 0 && width < PHONE_MAX ? "mobile" : "desktop";
}

export function buildItem(
  story: StoryRef,
  note: string,
  where: { pathname: string; search: string; width: number },
): ItemInput {
  return {
    note: note.trim().slice(0, LIMITS.note),
    area: { app: appForRef(story.refId), part: partFor(story) },
    route: routeFor(where.pathname, where.search),
    viewport: viewportFor(where.width),
  };
}
