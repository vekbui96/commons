import { appPath, type RegisteredApp } from "@/registry/registry";
import type { HandCard } from "../cards/types";
import { PUBLIC_WORDS, type CardWords } from "../cards/words";
import { ORDER } from "./parts";

const WORDS: Readonly<Record<string, CardWords | undefined>> = PUBLIC_WORDS;

/** The visitor's apps as cards, in the order they are dealt. */
export function guestCards(apps: readonly RegisteredApp[]): HandCard[] {
  const rank = (card: HandCard) => ORDER.indexOf(card.key);
  return apps
    .map(({ manifest }): HandCard => {
      const words = WORDS[manifest.id];
      return {
        key: manifest.id,
        name: words?.name ?? manifest.name,
        line: words?.line ?? manifest.description,
        ...(manifest.kind === "external" ? { href: manifest.url } : { to: appPath(manifest.id) }),
      };
    })
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
