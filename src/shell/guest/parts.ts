/**
 * The public homepage's words and which card goes where. World-readable: first person, plain,
 * nothing private (parts.test.ts checks this folder and ../cards/).
 */
import { PUBLIC_WORDS } from "../cards/words";

export const NAME = "Commons";
export const HEADLINE = "Things I build, and how I build them";
/**
 * Who "I" is: the name the public portfolio shows, and nothing else about the person. The one place on
 * the site that has it; parts.test.ts allows this exact line here and the name nowhere else.
 */
export const BYLINE = "I'm Ve Bui.";
export const HINT = "Pick a card to open it.";
export const EMPTY = "Nothing here yet.";
/** What screen readers call the cards. */
export const HAND_LABEL = "Apps and pages";

/**
 * The order the cards are dealt in. The last one lies on top (on a phone, the only one seen whole), so
 * it is who made this. An app that isn't here goes to the front, by name.
 */
export const ORDER: readonly string[] = [
  "changelog",
  "units",
  "resume-tailor",
  "riftbound",
  "cardlens",
  "agent-loops",
  "home-server",
  "portfolio",
];

/** Every string this page can show, apart from a new app's own manifest (the leak test reads these). */
export function allText(): string[] {
  const words: { name?: string; line: string }[] = Object.values(PUBLIC_WORDS);
  return [
    NAME,
    HEADLINE,
    BYLINE,
    HINT,
    EMPTY,
    HAND_LABEL,
    ...words.flatMap(({ name, line }) => (name ? [name, line] : [line])),
  ];
}
