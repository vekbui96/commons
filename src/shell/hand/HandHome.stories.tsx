import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { ALL_DOWN, BUSY, CLEAR, LOADING, SAMPLE_CARDS, SAMPLE_HAND } from "./fixtures";
import { HandHomeView } from "./HandHome";
import { setPins } from "./pins";

/** The whole private homepage with made-up apps and data. */
const meta = {
  title: "Private homepage/HandHome",
  component: HandHomeView,
  parameters: { layout: "fullscreen" },
  args: { cards: SAMPLE_CARDS, sources: BUSY, onRetry: fn() },
  beforeEach: () => {
    setPins(SAMPLE_HAND);
    return () => setPins(null);
  },
} satisfies Meta<typeof HandHomeView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Busy: Story = {};
export const NothingWaiting: Story = { args: { sources: CLEAR } };
export const Loading: Story = { args: { sources: LOADING } };
export const SourcesDown: Story = { args: { sources: ALL_DOWN } };
export const EmptyHand: Story = {
  beforeEach: () => {
    setPins([]);
  },
};
