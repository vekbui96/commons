/** What a card in the hand needs, on either site. */
export interface HandCard {
  /** An app's id (or another stable key): its art and its place in the hand go by it. */
  key: string;
  name: string;
  line: string;
  /** A route in Commons, or `href` for a site elsewhere (opens in a new tab). */
  to?: string;
  href?: string;
}

/** A short live count on a card ("2 waiting"). */
export interface Live {
  n: number;
  word: string;
}
