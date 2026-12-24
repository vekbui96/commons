import type { Card } from "./catalog";
import type { TodaySources } from "./today";

/** Made-up cards and data for the stories and tests (never imported by the site). */
const card = (
  key: string,
  name: string,
  line: string,
  group: Card["group"],
  more: Partial<Card> = {},
): Card => ({
  key,
  name,
  line,
  group,
  words: name,
  to: `/apps/${key}`,
  ...more,
});

export const SAMPLE_CARDS: readonly Card[] = [
  card("cardlens", "Card shelf", "A sample app about cards", "play", {
    to: undefined,
    href: "https://example.com/",
  }),
  card("units", "Unit helper", "Length, weight and temperature", "make"),
  card("tab-ops", "Status", "What is running today", "run", { to: "/tab/ops", tabId: "ops" }),
  card("plans", "Plan board", "Every plan and its questions", "run"),
  card("garden", "Garden log", "No art of its own yet", "more"),
  card("home", "Lamp test", "Not connected yet", "aside"),
];

export const SAMPLE_HAND = ["cardlens", "units", "tab-ops", "plans", "garden"];

const plans: TodaySources["plans"] = { status: "ok", data: { plans: 2, questions: 5, title: null } };

/** Two items in the loops' inbox and one more in Ops, a run going, five open questions. */
export const BUSY: TodaySources = {
  ops: { status: "ok", needsYou: 2, stale: false },
  loops: {
    status: "ok",
    data: {
      waiting: [
        { id: "a", kind: "review", loop: "cardlens", title: "Sample screen" },
        { id: "b", kind: "input", loop: "commons", title: "Which sample first?" },
      ],
      stopped: [],
      running: [{ loop: "portfolio", title: "Sample page", step: "step 6 of 11" }],
    },
  },
  plans,
};

export const CLEAR: TodaySources = {
  ops: { status: "ok", needsYou: 0, stale: false },
  loops: { status: "ok", data: { waiting: [], stopped: [], running: [] } },
  plans: { status: "ok", data: { plans: 0, questions: 0, title: null } },
};

/** The same, but Ops also has eight suggestions in its count. */
export const SUGGESTING: TodaySources = {
  ...BUSY,
  ops: { status: "ok", needsYou: 10, stale: false, suggestions: 8 },
};

/** Nothing but suggestions. */
export const ONLY_SUGGESTIONS: TodaySources = {
  ...CLEAR,
  ops: { status: "ok", needsYou: 8, stale: false, suggestions: 8 },
};

export const LOADING: TodaySources = {
  ops: { status: "loading", needsYou: null, stale: false },
  loops: { status: "loading", data: null },
  plans: { status: "loading", data: null },
};

export const ALL_DOWN: TodaySources = {
  ops: { status: "failed", needsYou: null, stale: false },
  loops: { status: "failed", data: null },
  plans: { status: "failed", data: null },
};
