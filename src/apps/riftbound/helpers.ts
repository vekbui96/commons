import { ANSWERS } from "./cards";
import type { Card, DeckVersion } from "./model";

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Answers to this card in my deck, from the rules in cards.ts ANSWERS. */
export function answersIn(
  card: Card,
  deck: DeckVersion,
): { card: string; how: string; sideboard: boolean }[] {
  const main = new Set(deck.main.map((e) => e.card));
  const side = new Set(deck.sideboard.map((e) => e.card));
  return ANSWERS.filter((a) => (main.has(a.card) || side.has(a.card)) && a.test(card)).map((a) => ({
    card: a.card,
    how: a.how,
    sideboard: !main.has(a.card),
  }));
}
