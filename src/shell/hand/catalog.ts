import type { RegisteredApp } from "@/registry/registry";
import { appPath } from "@/registry/registry";
import { linkTarget } from "@/tabs/registry";
import type { TabDefinition } from "@/tabs/types";
import type { HandCard } from "../cards/types";
import { PUBLIC_WORDS } from "../cards/words";

/**
 * Everything the private homepage can open, as cards: this build's apps plus the tabs that are a
 * place of their own (Ops, Consulting, NFC controls, Profiles). Names, one-liners and groups for
 * the ones known here; a new app needs no entry (it shows its manifest's name and description under
 * "More", with the default art) until someone gives it a home.
 *
 * Private build only. The public apps' short wording is in ../cards/words.ts, which the public site
 * uses too.
 */
export const GROUPS = [
  { id: "play", label: "Play" },
  { id: "make", label: "Make" },
  { id: "run", label: "Run" },
  { id: "about", label: "About" },
  { id: "more", label: "More" },
  { id: "aside", label: "Set aside" },
] as const;
export type GroupId = (typeof GROUPS)[number]["id"];

/** `key`: an app's id, or `tab-<id>` for a tab. Pins are stored by it. */
export interface Card extends HandCard {
  group: GroupId;
  /** More words Find matches: the full name and description. */
  words: string;
  /** The tab whose badge count this card shows. */
  tabId?: string;
}

interface Entry {
  name?: string;
  line?: string;
  group: GroupId;
}

export const OPS_KEY = "tab-ops";
export const LOOPS_KEY = "loops-queue";
export const PLANS_KEY = "plans";

const ENTRIES: Readonly<Record<string, Entry>> = {
  todo: { line: "Today's list, and what's left over", group: "run" },
  cardlens: { ...PUBLIC_WORDS.cardlens, group: "play" },
  riftbound: { ...PUBLIC_WORDS.riftbound, group: "play" },
  "3d-studio": { line: "From a sketch to a printable model", group: "make" },
  "resume-tailor": { ...PUBLIC_WORDS["resume-tailor"], group: "make" },
  units: { ...PUBLIC_WORDS.units, group: "make" },
  "component-library": { line: "Every reusable part, with feedback", group: "make" },
  [OPS_KEY]: { line: "What's wrong and what's waiting", group: "run" },
  [LOOPS_KEY]: { name: "Loops", line: "What the agents are building now", group: "run" },
  [PLANS_KEY]: { line: "Every plan and its open questions", group: "run" },
  "tab-consulting": { line: "Clients, work and the desk", group: "run" },
  nexus: { line: "The desk companion and its notes", group: "run" },
  "tab-nfc": { line: "Tap a tag, run a shortcut", group: "run" },
  "server-map": { name: "Live map", line: "What runs, and what reaches it", group: "run" },
  portfolio: { ...PUBLIC_WORDS.portfolio, group: "about" },
  "agent-loops": { ...PUBLIC_WORDS["agent-loops"], group: "about" },
  "home-server": { ...PUBLIC_WORDS["home-server"], group: "about" },
  changelog: { ...PUBLIC_WORDS.changelog, group: "about" },
  "tab-profiles": { line: "Who sees which apps on the public site", group: "about" },
  home: { line: "Lights and plugs. Not connected yet", group: "aside" },
  "private-check": { name: "Private check", line: "Tests the private API", group: "aside" },
};

/**
 * The hand before anyone changes it, left to right. The middle card starts in front: the to-do list,
 * the one opened every day. Nine at most (HAND_MAX), so Nexus is one tap further, in All and Find.
 */
export const DEFAULT_HAND: readonly string[] = [
  "resume-tailor",
  "3d-studio",
  "cardlens",
  "riftbound",
  "todo",
  OPS_KEY,
  LOOPS_KEY,
  PLANS_KEY,
  "tab-consulting",
];

export function buildCards(apps: readonly RegisteredApp[], tabs: readonly TabDefinition[]): Card[] {
  const fromApps = apps.map(({ manifest }): Card => {
    const entry = ENTRIES[manifest.id];
    return {
      key: manifest.id,
      name: entry?.name ?? manifest.name,
      line: entry?.line ?? manifest.description,
      group: entry?.group ?? "more",
      words: `${manifest.name} ${manifest.description}`,
      ...(manifest.kind === "external" ? { href: manifest.url } : { to: appPath(manifest.id) }),
    };
  });
  const fromTabs = tabs.flatMap((tab): Card[] => {
    // The app lists are the cards themselves.
    if (tab.kind === "apps") return [];
    const key = `tab-${tab.id}`;
    const entry = ENTRIES[key];
    const link = tab.kind === "link" ? linkTarget(tab) : null;
    return [
      {
        key,
        name: entry?.name ?? tab.label,
        line: entry?.line ?? `Open ${tab.label}`,
        group: entry?.group ?? "more",
        words: tab.label,
        tabId: tab.id,
        ...(link ? { href: link.href } : { to: `/tab/${tab.id}` }),
      },
    ];
  });
  // Known cards keep the order written above; new ones follow, by name.
  const order = Object.keys(ENTRIES);
  const rank = (card: Card) => (order.includes(card.key) ? order.indexOf(card.key) : order.length);
  return [...fromApps, ...fromTabs].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export interface CardGroup {
  id: GroupId;
  label: string;
  cards: Card[];
}

/** The groups that have cards, in order. */
export function groupCards(cards: readonly Card[]): CardGroup[] {
  return GROUPS.map((g) => ({ ...g, cards: cards.filter((c) => c.group === g.id) })).filter(
    (g) => g.cards.length > 0,
  );
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Cards matching every typed word: names that start with the text first, then names, then the rest. */
export function findCards(cards: readonly Card[], query: string): Card[] {
  const text = plain(query).trim();
  if (!text) return [...cards];
  const words = text.split(/\s+/);
  const score = (card: Card): number => {
    const name = plain(card.name);
    const all = `${name} ${plain(card.line)} ${plain(card.words)}`;
    if (!words.every((w) => all.includes(w))) return 0;
    if (name.startsWith(text)) return 3;
    return words.every((w) => name.includes(w)) ? 2 : 1;
  };
  return cards
    .map((card) => ({ card, score: score(card) }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((m) => m.card);
}
