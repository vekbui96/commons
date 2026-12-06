import { Lexer, type Token } from "marked";

/** Markdown to marked's tokens (GitHub flavour: tables, task lists). */
export function lex(markdown: string): Token[] {
  return new Lexer({ gfm: true }).lex(markdown);
}

/** The app address for a plan or another markdown file in the repo. */
export function planSearch(slug: string): string {
  return `?plan=${encodeURIComponent(slug)}`;
}

export function docSearch(path: string): string {
  return `?doc=${encodeURIComponent(path)}`;
}
