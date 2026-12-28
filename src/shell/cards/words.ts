/**
 * Short names and one-liners for the public apps' cards: an app's full name and description
 * (its manifest) are written for its own page and don't fit a card. An app without an entry
 * shows its manifest's words.
 *
 * World-readable, so the public site's rules apply: first person, plain, nothing private.
 */
export interface CardWords {
  name?: string;
  line: string;
  /** The app's page on the public site is headed by the card's name too, not the manifest's longer one. */
  headsPage?: true;
}

export const PUBLIC_WORDS = {
  cardlens: { line: "Card search, prices and a collection" },
  riftbound: { name: "Riftbound", line: "Know the matchup before you sit down" },
  "resume-tailor": { line: "Match a resume to a job posting" },
  units: { line: "Length, weight and temperature" },
  portfolio: { line: "My work, and how to reach me" },
  "agent-loops": { name: "Agentic Workflow", line: "How my agents ship changes", headsPage: true },
  "home-server": { line: "How my home server is put together" },
  changelog: { line: "What I've shipped lately" },
} satisfies Record<string, CardWords>;

/** What an app's public page is headed with: its manifest's name, unless its card's name is meant to. */
export function pageName(appId: string, manifestName: string): string {
  const words = (PUBLIC_WORDS as Readonly<Record<string, CardWords | undefined>>)[appId];
  return (words?.headsPage && words.name) || manifestName;
}
