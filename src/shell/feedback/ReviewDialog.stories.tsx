import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { json, mockFetch, sampleImage } from "@/storybook/mockFetch";
import type { Batch, Inbox, Item } from "./api";
import { ReviewDialog } from "./ReviewDialog";
import { NO_NOTE, type useDraft } from "./useDraft";
import "./feedback.css";

/** "Done": the review form, one card per item. Sample items, a fake draft, no server. */
const now = "2026-01-01T12:00:00.000Z";
const item = (n: number, over: Partial<Item> = {}): Item => ({
  id: `item-${n}`,
  batchId: "batch-sample",
  position: n,
  note: NO_NOTE,
  area: { app: "commons-shell", part: null },
  route: "#/tab/public",
  viewport: "desktop",
  screenshot: null,
  createdAt: now,
  updatedAt: now,
  ...over,
});
const batch = (items: Item[]): Batch => ({
  id: "batch-sample",
  status: "draft",
  kind: "feedback",
  createdAt: now,
  updatedAt: now,
  submittedAt: null,
  items,
  inbox: null,
});

type Draft = ReturnType<typeof useDraft>;
function fakeDraft(items: Item[], submit?: () => Promise<Batch>): Draft {
  const b = batch(items);
  return {
    state: { status: "ready", batch: b },
    batch: b,
    load: async () => {},
    add: async () => items[0]!,
    update: async () => {},
    remove: async () => {},
    submit: submit ?? (async () => ({ ...b, status: "submitted", submittedAt: now })),
  };
}

const inbox: Inbox = {
  spoolReady: true,
  counts: { draft: 0, submitted: 1, "picked-up": 0, planned: 1, done: 3, rejected: 0, failed: 0 },
  batches: [
    {
      id: "batch-sample",
      submittedAt: now,
      itemCount: 2,
      inbox: { state: "submitted", updatedAt: now, refs: [], spool: "outbox" },
    },
    {
      id: "batch-older",
      submittedAt: "2025-12-30T09:00:00.000Z",
      itemCount: 1,
      inbox: { state: "planned", updatedAt: now, refs: ["#12"], spool: "processed" },
    },
    {
      id: "batch-oldest",
      submittedAt: "2025-12-29T09:00:00.000Z",
      itemCount: 4,
      inbox: {
        state: "failed",
        updatedAt: now,
        refs: [],
        spool: "processed",
        reason: "needs-ve",
        note: "plan refused twice",
      },
    },
  ],
};

const withShot = item(1, {
  note: "The legend overlaps the chart at phone width (sample).",
  viewport: "mobile",
  screenshot: { bytes: 2048, width: 390, height: 240, sha256: "0".repeat(64) },
});

const meta = {
  title: "Feedback/ReviewDialog",
  component: ReviewDialog,
  parameters: { layout: "fullscreen" },
  beforeEach: () =>
    mockFetch([
      {
        match: /\/screenshot$/,
        answer: () => new Response(sampleImage(), { headers: { "Content-Type": "image/svg+xml" } }),
      },
      { match: /\/inbox$/, answer: json(inbox) },
    ]),
  args: {
    draft: fakeDraft([withShot, item(2)]),
    onAddNote: fn(async () => null),
    onClose: fn(),
    onFinished: fn(),
  },
} satisfies Meta<typeof ReviewDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithItems: Story = {};
export const Empty: Story = { args: { draft: fakeDraft([]) } };
/** Submit with an item that has no note: the card says so. */
export const MissingNote: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await body.findByRole("button", { name: /Submit 2 items/ }));
    await expect(await body.findByText("Item 2 needs a note.")).toBeVisible();
  },
};
/** After a successful submit: "Feedback sent" and the inbox. */
export const Sent: Story = {
  args: { draft: fakeDraft([withShot]) },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await body.findByRole("button", { name: /Submit 1 item/ }));
    await expect(await body.findByText("Feedback sent")).toBeVisible();
  },
};
/** The server refused the submit. */
export const SubmitFailed: Story = {
  args: {
    draft: fakeDraft([withShot], async () => {
      throw new Error(
        "The feedback inbox isn't set up on the server yet. Your draft is safe; try again later.",
      );
    }),
  },
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await body.findByRole("button", { name: /Submit 1 item/ }));
  },
};
