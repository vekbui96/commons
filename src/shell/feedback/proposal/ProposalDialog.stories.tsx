import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { mockFetch, sampleImage } from "@/storybook/mockFetch";
import type { Item } from "../api";
import { emptyForm } from "./form";
import { ProposalDialog } from "./ProposalDialog";
import "../feedback.css";
import "./proposal.css";

/** "Propose an app": the form, with sample text only. */
const now = "2026-01-01T12:00:00.000Z";
const sketch: Item = {
  id: "sketch-1",
  batchId: "batch-sample",
  position: 1,
  note: "Rough layout of the main screen (sample).",
  area: null,
  route: "#/tab/private",
  viewport: "desktop",
  screenshot: { bytes: 2048, width: 390, height: 240, sha256: "0".repeat(64) },
  createdAt: now,
  updatedAt: now,
};

const filled = {
  name: "Sample tracker",
  summary: "Keeps a short list of things to check each week (sample proposal).",
  audience: "me" as const,
  mustHaves: ["Works on a phone", "Saves without an account"],
};

const meta = {
  title: "Feedback/ProposalDialog",
  component: ProposalDialog,
  parameters: { layout: "fullscreen" },
  beforeEach: () =>
    mockFetch([
      {
        match: /\/screenshot$/,
        answer: () => new Response(sampleImage(), { headers: { "Content-Type": "image/svg+xml" } }),
      },
    ]),
  args: {
    visibility: "private",
    form: emptyForm(),
    errors: {},
    loading: false,
    sketches: [],
    noteFor: (item: Item) => item.note,
    problem: null,
    busy: false,
    sent: false,
    focus: { kind: "name" },
    onChange: fn(),
    onBlur: fn(),
    onNote: fn(),
    onNoteBlur: fn(),
    onRemoveSketch: fn(),
    onAddSketch: fn(),
    onImage: fn(),
    onSubmit: fn(),
    onClose: fn(),
  },
} satisfies Meta<typeof ProposalDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const PublicApp: Story = { args: { visibility: "public" } };
export const Filled: Story = { args: { form: filled, sketches: [sketch] } };
export const Loading: Story = { args: { loading: true } };
export const Errors: Story = {
  args: {
    errors: { name: "Give it a name.", summary: "Say what it does." },
    problem: "The proposal needs a name and what it does before it can be sent.",
  },
};
export const Sending: Story = { args: { form: filled, busy: true } };
export const Sent: Story = { args: { form: filled, sent: true } };
