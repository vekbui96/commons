/**
 * The changelog, hand-curated from git history at authoring time (nothing is
 * fetched at runtime). Newest first. Public projects only: the portfolio site
 * and its contact API, CardLens, Commons, and the agent loops as a whole.
 * Plain words: no host names, ports, paths, repository or account names,
 * versions, model names, budget numbers or links. `parts.test.ts` checks every
 * string for those, and that the list stays sorted.
 */

export type ProjectId = "portfolio" | "contact-api" | "cardlens" | "commons" | "loops";

export const PROJECTS: Record<ProjectId, string> = {
  portfolio: "Portfolio",
  "contact-api": "Contact API",
  cardlens: "CardLens",
  commons: "Commons",
  loops: "Agent loops",
};

export const PROJECT_ORDER: ProjectId[] = ["portfolio", "contact-api", "cardlens", "commons", "loops"];

export interface Entry {
  id: string;
  /** ISO date (YYYY-MM-DD) the work shipped; the last day for a group. */
  date: string;
  project: ProjectId;
  title: string;
  /** What was wrong or missing, in one line. */
  problem: string;
  /** What shipped, in one line. */
  shipped: string;
}

export const INTRO =
  "Work I've shipped across my public projects, newest first. Small commits are grouped into one entry. Each entry says what the problem was and what changed. Some of it was built by my agent loops after I approved it.";

export const ENTRIES: Entry[] = [
  {
    id: "commons-riftbound",
    date: "2026-12-13",
    project: "commons",
    title: "Riftbound matchup companion",
    problem:
      "Preparing for a match in Riftbound, a card game, meant looking up each matchup in several places.",
    shipped:
      "One page for a deck's matchups: the threats, what to swap from the sideboard and a 30-second summary, with a label on each tip saying where it came from.",
  },
  {
    id: "commons-home-map",
    date: "2026-12-02",
    project: "commons",
    title: "Server map",
    problem: "There was no simple way to show how my home server is put together without exposing it.",
    shipped:
      "A static map of the server, grouped by who can reach each part, with the details that would help an attacker left out.",
  },
  {
    id: "portfolio-print",
    date: "2026-11-27",
    project: "portfolio",
    title: "Print stylesheet",
    problem:
      "Printing the portfolio or saving it as a PDF gave a page laid out for the screen, with dark sections and navigation.",
    shipped: "A print stylesheet that lays the page out as a readable document.",
  },
  {
    id: "api-log-lines",
    date: "2026-11-27",
    project: "contact-api",
    title: "Honest log lines",
    problem:
      "A message containing line breaks or control characters could split or fake entries in the contact API's log.",
    shipped: "Submitted values are stripped of control characters before they are logged.",
  },
  {
    id: "cardlens-trade-builder",
    date: "2026-11-27",
    project: "cardlens",
    title: "Trade builder",
    problem: "Planning a trade meant adding up both sides by hand.",
    shipped:
      "A trade builder: choose what you give and what you get, see the balance, copy it as text or save it as an image, and mark it done with Undo.",
  },
  {
    id: "loops-deploy-check",
    date: "2026-11-25",
    project: "loops",
    title: "Deploy checks decided before the merge",
    problem:
      "Two builds were merged and then rolled back because the way to verify their deploy was chosen after the merge.",
    shipped:
      "The deploy check is now chosen and validated before the merge, and build sessions can see CI's visual-regression images.",
  },
  {
    id: "portfolio-forced-colors",
    date: "2026-11-25",
    project: "portfolio",
    title: "High Contrast support",
    problem:
      "In Windows High Contrast mode the navigation, project filters, cards and focus rings lost their outlines.",
    shipped: "Forced-colors styles that keep each of them visible.",
  },
  {
    id: "cardlens-insights",
    date: "2026-11-25",
    project: "cardlens",
    title: "Collection insights",
    problem: 'CardLens couldn\'t answer "what is my collection?" beyond a single total.',
    shipped:
      "An Insights screen with the most valuable cards, value by set, and what was added this month and what it is worth now.",
  },
  {
    id: "cardlens-add-many",
    date: "2026-11-25",
    project: "cardlens",
    title: "Add many cards, and a backup",
    problem:
      "Adding a stack of cards meant searching for them one at a time, and there was no way to take the collection elsewhere.",
    shipped:
      "Paste a list, a whole-set range or a CSV, preview what will be added, add it all with Undo; plus a Back up section that exports cards and binders as CSV and JSON.",
  },
  {
    id: "commons-launch",
    date: "2026-11-25",
    project: "commons",
    title: "Commons",
    problem: "My small apps and utilities had nowhere common to live.",
    shipped:
      "This site: a home page of apps where adding one is a folder and a manifest, one style system for light and dark, CI and an automatic deploy, and visitor profiles that pick which apps a visitor sees.",
  },
  {
    id: "api-hardening",
    date: "2026-11-24",
    project: "contact-api",
    title: "Contact API hardening",
    problem:
      "Malformed JSON got a different error shape from the one the form expects, and a client could change the rate limiter's key by forging a header.",
    shipped:
      "Unreadable requests return the contract's 400 shape, the rate limiter keys on the address added by the proxy, and tests pin the whole contract.",
  },
  {
    id: "cardlens-polish",
    date: "2026-11-24",
    project: "cardlens",
    title: "Loading and error states",
    problem:
      "Screens that were still loading or had failed looked blank or broken, and some labels were hard to read on a phone.",
    shipped:
      "Shared loading placeholders and error notices with a reason and Try again, used across the app, plus readability fixes on Home, Collection, Binders and Scan.",
  },
  {
    id: "portfolio-projects",
    date: "2026-11-23",
    project: "portfolio",
    title: "Projects section",
    problem:
      "The projects list gave no sense of how many projects each filter held, several cards could be open at once, and none could be linked to.",
    shipped:
      "Counts on the filter chips, one card open at a time, a link that opens a project, and a tighter phone layout.",
  },
  {
    id: "portfolio-first-load",
    date: "2026-11-23",
    project: "portfolio",
    title: "Lighter first load, better link previews",
    problem: "The first visit downloaded the code for every section, and shared links had thin previews.",
    shipped:
      "Below-the-fold sections and the heavier Fit Analyzer and Projects code load when needed, and the page has proper titles, descriptions and preview tags.",
  },
  {
    id: "cardlens-showcase",
    date: "2026-11-23",
    project: "cardlens",
    title: "Showing a binder off",
    problem: "A shared binder opened as a grid of small cards.",
    shipped:
      "A card-first page for visitors, a Show off mode that goes one large card at a time, and a preview of what a visitor will see before the link is copied.",
  },
  {
    id: "loops-needs-ve",
    date: "2026-11-23",
    project: "loops",
    title: "A hard stop after an uncertain deploy",
    problem:
      "After a deploy that could be neither verified nor rolled back, the run stopped, but the next run could start before anyone had checked.",
    shipped:
      "A flag that only I can clear stops every later run, and new approvals wait until I have checked the live site.",
  },
  {
    id: "portfolio-a11y",
    date: "2026-11-22",
    project: "portfolio",
    title: "Accessibility pass",
    problem:
      "Some labels on dark sections failed contrast, jump buttons scrolled without moving focus, and form errors were not announced.",
    shipped:
      "Contrast fixes, focus that follows the jump buttons, a contact form that focuses the first invalid field and announces errors, and a Fit Analyzer that announces its result.",
  },
  {
    id: "cardlens-want-list",
    date: "2026-11-22",
    project: "cardlens",
    title: "Want list",
    problem:
      "Finishing a set meant working out by hand which cards were still missing and what they would cost.",
    shipped:
      "A want list of every missing card across started sets, with filters, a priced total, a copy button and the cost to finish each set.",
  },
  {
    id: "cardlens-value",
    date: "2026-11-21",
    project: "cardlens",
    title: "Value over time",
    problem: "The collection's value was a single number with no history.",
    shipped:
      "A daily value history on the server, a value-over-time chart on Home and a Biggest movers panel with weekly and monthly changes.",
  },
  {
    id: "cardlens-install",
    date: "2026-11-21",
    project: "cardlens",
    title: "Installable on a phone",
    problem: "CardLens opened as a browser tab, and the header slid under the notch on newer phones.",
    shipped: "An installable app with a header that clears the notch.",
  },
  {
    id: "loops-kit",
    date: "2026-11-21",
    project: "loops",
    title: "One shared kit for every loop",
    problem: "The portfolio and CardLens loops had drifted apart, and fixes had to be made twice.",
    shipped:
      "Both loops run on the same kit: one fresh session per job, one automatic retry for failures outside the change, and big features as specs built in slices.",
  },
  {
    id: "cardlens-pricing",
    date: "2026-11-16",
    project: "cardlens",
    title: "Complete prices for big sets",
    problem:
      "Sets with more than 250 cards were only priced and listed up to the first page, and an incomplete answer could be cached for a month.",
    shipped: "Every page of a set is fetched and priced, and partial answers are never cached for long.",
  },
  {
    id: "portfolio-contact-timeout",
    date: "2026-11-16",
    project: "portfolio",
    title: "Contact form that can't hang",
    problem:
      "If the server didn't answer, the contact form said \"Sending\" forever, and the API's rate limiter kept every key it had ever seen.",
    shipped: "The form times out with a clear message, and the rate limiter drops expired keys.",
  },
  {
    id: "loops-launch",
    date: "2026-11-16",
    project: "loops",
    title: "The first agent loop",
    problem: "Small improvements to the portfolio waited for my free time.",
    shipped:
      "A daily unattended run that proposes changes and, after I approve one, builds, tests, merges, deploys, verifies and rolls back by itself, without admin rights.",
  },
  {
    id: "cardlens-binders",
    date: "2026-09-28",
    project: "cardlens",
    title: "Binders that feel like binders",
    problem: "A binder scrolled as one long list, and filling one on a phone didn't work.",
    shipped: "Pages that turn, a picker tray, 16-pocket pages, and a fixed fill on phones.",
  },
  {
    id: "cardlens-redesign",
    date: "2026-09-07",
    project: "cardlens",
    title: "The redesigned app",
    problem: "The first version of CardLens had grown screen by screen and didn't feel like one app.",
    shipped:
      "Every screen rebuilt on one design, from Home through Scan to the public share pages, plus card-name autofill in every search box.",
  },
];

/** "2026-11-27" -> "Nov 27, 2026", without the visitor's time zone moving the day. */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Every human-readable string on the page (the leak test reads these). */
export function allText(): string[] {
  return [
    INTRO,
    ...Object.values(PROJECTS),
    ...ENTRIES.flatMap((entry) => [entry.title, entry.problem, entry.shipped]),
  ];
}
