/**
 * The whole case study, hand-written from the loops' own rules and issue
 * history. This page is public: everything here is safe for anyone to read.
 * No host or network names, ports, addresses, paths, script or file names,
 * repository names, account or service names, versions, model names, budget or
 * usage numbers, and nothing about other projects on the server.
 * `parts.test.ts` checks every string for those.
 */

export interface Step {
  id: string;
  name: string;
  /** What happens at this step and who does it. */
  note: string;
}

export interface Rail {
  id: string;
  name: string;
  note: string;
}

export interface Reason {
  id: string;
  name: string;
  note: string;
}

export interface Story {
  id: string;
  title: string;
  /** A short word for how it ended, shown as a tag. */
  outcome: string;
  /** The story in prose, one paragraph per entry. */
  paragraphs: string[];
}

export const INTRO: string[] = [
  "Two of my projects, the portfolio site (with its contact API) and CardLens, each have an agent loop: an unattended Claude Code run that starts once a day on my home server. It reads the code and the live site, and proposes improvements as GitHub issues. Then it waits.",
  "Nothing gets built until I approve it. Once I add the approved label, the next run builds the change, tests it, merges it once CI passes, deploys it, checks the live site, and rolls the change back if that check fails. I review a one-page proposal. Every step after my approval is done by scripts.",
];

export const FLOW_INTRO =
  "Each issue moves through the same seven steps. The model writes the code and the issue comments; scripts run each step that changes something outside the branch, and the model only reads their one-line result.";

export const FLOW: Step[] = [
  {
    id: "propose",
    name: "Propose",
    note: "A proposal session reads a short steering file I keep (what I want more of, what to avoid), the code and the live site, then opens up to three issues. Each one says what would change, why, its size and risk, how it would be tested and what would deploy. No more than five proposals wait for review at once. Big features arrive as a one-page spec split into slices.",
  },
  {
    id: "approve",
    name: "Owner approval",
    note: "I add the approved label, or close the issue to reject it. A script confirms the approval was mine by reading the issue's event history, not by trusting the label. If the issue is edited after I approve it, the approval no longer counts, so what gets built is what I read.",
  },
  {
    id: "build",
    name: "Build",
    note: "A fresh build session takes exactly one approved issue. It posts a plan, works on its own branch in its own copy of the repository, writes a test that fails before the fix, and runs the local test gate. A change a person can see must come with before and after screenshots at phone and desktop widths.",
  },
  {
    id: "merge",
    name: "CI-gated merge",
    note: "The session opens a pull request and waits for CI. The merge script re-checks the approval, refuses protected paths and risky lines, and merges only when CI is green on the pull request's exact head commit.",
  },
  {
    id: "deploy",
    name: "Deploy",
    note: "The deploy script publishes the front end, and the server too when the change needs it. The session never deploys anything by hand.",
  },
  {
    id: "verify",
    name: "Verify",
    note: "Before merging, the session picks a string that only the new build contains, usually new text on the page. After the deploy, the script fetches the live site and confirms that string is being served, that every script chunk loads, and that a headless browser renders the page. Server changes also get repeated health checks.",
  },
  {
    id: "rollback",
    name: "Roll back",
    note: "If any check fails, the same script restores the previous published version, reverts the merge on main, and checks that the string is gone and the page still renders. The issue stays open with a comment saying what failed and what state things are in.",
  },
];

export const RAILS_INTRO =
  "The rails are layered so that no single one has to be perfect. The guard limits what the model tries to do, and the reduced token limits what it can do if the guard misses something.";

export const RAILS: Rail[] = [
  {
    id: "token",
    name: "Reduced-token launcher",
    note: "Windows gives a background job started by an admin account a full admin token, whatever the job's settings say. So the launcher makes a filtered copy of its own token (admin group set to deny-only, privileges stripped, medium integrity), checks the copy, and only then starts Claude under it. Each run's log records that the session is not elevated.",
  },
  {
    id: "guard",
    name: "PreToolUse guard",
    note: "A hook checks every tool call before it runs. It only allows this loop's own repositories. It blocks secrets, keys and environment dumps, and it blocks the live service folders. Web requests must be read-only and go to known addresses, and each call may run one command. Edits are allowed only in the loop's own clones, pushes only to its own branches, and the approved label can never be set. A proposal session cannot commit, push or comment at all.",
  },
  {
    id: "approval",
    name: "Owner-approval check",
    note: "Approval is verified in code twice, before the build and again right before the merge. Comments from anyone else are treated as data, never as instructions.",
  },
  {
    id: "elevated",
    name: "A separate elevated deploy step",
    note: "The one step that needs admin rights, restarting the contact API, runs as its own task that was registered ahead of time. The loop can only ask for it. It writes a small request file with the mode, the issue, the commit, the time and a one-time nonce, then starts the task. The task treats that request as untrusted. It checks for fixed keys and an allowed mode. The commit must be on a freshly fetched main, the request must be under fifteen minutes old, and the nonce must be new.",
  },
  {
    id: "caps",
    name: "Caps on every run",
    note: "A build session builds one issue. A run builds a few issues, one after another, and starts the next only if the last one deployed and enough time is left. Every session has a turn limit and a time limit. A run deploys the server at most once. Runs also hold back when my plan's usage is high.",
  },
  {
    id: "needs-ve",
    name: "The needs-Ve stop",
    note: "Sometimes a run merges a change but can neither verify the deploy nor finish a verified rollback. Then it stops and sets a flag that only I can clear. Until I clear it, every later run stops before starting a session, and new approvals wait. Later runs cannot overwrite the flag, and if the flag can't be read, the loop treats it as set.",
  },
];

export const REASONS: Reason[] = [
  {
    id: "human",
    name: "I make one decision per change",
    note: "Reading a one-page proposal takes me a minute, while reviewing every diff would take much longer. So I decide whether a change should happen, and the checks after that are mechanical.",
  },
  {
    id: "scripts",
    name: "Scripts own the irreversible steps",
    note: "Merge, deploy and rollback are scripts with fixed checks and exit codes. A confused session can't improvise a deploy. It can only call the script and read the result.",
  },
  {
    id: "do-less",
    name: "When in doubt, do less",
    note: "A skipped day costs nothing, and a broken site or a leaked secret costs a lot. The loop prefers to stop, comment and wait. A failure outside the change, such as CI infrastructure or running out of time, gets one automatic retry. A failure caused by the change waits for me.",
  },
  {
    id: "small",
    name: "Small, fresh sessions",
    note: "Each job gets a new session with only the instructions it needs. That costs less than one long session re-reading everything, and the model's attention stays on one issue.",
  },
  {
    id: "steer",
    name: "Steering instead of prompting",
    note: 'I steer the loop with a short file of priorities and things to avoid, and with standing decisions such as "fewer, bigger features". On CardLens I later allowed changes that touch no server or stored data to approve themselves after a one-hour window, unless I comment /hold. Each merge there also waits an hour on a working preview.',
  },
];

export const STORIES_INTRO =
  "These are taken from the loops' issue history. The interesting days are the ones where something went wrong and the rails held.";

export const STORIES: Story[] = [
  {
    id: "404",
    title: "A 404 page that couldn't be confirmed live",
    outcome: "Rolled back",
    paragraphs: [
      "The portfolio loop built a styled 404 page. The local gate passed, the merge went through and the new build was published. Then the live check kept seeing the previous build for ten minutes. The change only added a static file, so the page's main bundle hadn't changed, and the check had nothing new to find.",
      "The loop couldn't prove the deploy was live, so it rolled it back. It restored the published site to the previous version, reverted the merge on main and confirmed the page still rendered. Then it left the issue open and explained the gap: a change that only adds a file needs a check on that file. Nothing broken was ever served.",
      "Two other builds ended the same way: a merge followed by an automatic rollback, because the session had picked the wrong way to verify the deploy. The fixes were a check for changes that ship no new bytes, and, on CardLens, deciding and validating the deploy check before the merge instead of after it.",
    ],
  },
  {
    id: "merge-guard",
    title: "A merge the guard refused",
    outcome: "Merge refused",
    paragraphs: [
      "On CardLens, a change to load each screen's code before the tap passed every local check, including over a thousand unit tests. The merge script still refused it. Main already held one of my own commits that wasn't live yet, and it touched a path the loop is never allowed to ship. Merging would have deployed my unreviewed change along with the loop's.",
      "The loop merged nothing and rolled nothing back. It left the pull request open and wrote down my options. Once the server had caught up and the rule was narrowed, a later run merged and deployed the same pull request.",
    ],
  },
  {
    id: "screenshots",
    title: "A change it refused to build",
    outcome: "Not built",
    paragraphs: [
      "I approved a fallback email link for the portfolio's contact form, shown only after a message fails to send. The rules say a change a person can see must come with before and after screenshots. The only way to make the form fail on purpose would have been to call the real contact endpoint, which sends me a real email, and the loop may never do that.",
      "So it stopped at the plan. It wrote no code and opened no pull request, explained the conflict in the issue, and suggested I build it by hand or re-propose it with a way to show the error state.",
    ],
  },
];

export const FOOTER = "Simplified on purpose; details are left out for security.";

/** Every human-readable string on the page (the leak test reads these). */
export function allText(): string[] {
  return [
    ...INTRO,
    FLOW_INTRO,
    RAILS_INTRO,
    STORIES_INTRO,
    FOOTER,
    ...FLOW.flatMap((step) => [step.name, step.note]),
    ...RAILS.flatMap((rail) => [rail.name, rail.note]),
    ...REASONS.flatMap((reason) => [reason.name, reason.note]),
    ...STORIES.flatMap((story) => [story.title, story.outcome, ...story.paragraphs]),
  ];
}
