import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { ALL_DOWN, BUSY, CLEAR, LOADING, ONLY_SUGGESTIONS, SUGGESTING } from "./fixtures";
import { buildToday } from "./today";
import { TodayPanel } from "./TodayPanel";
import "../cards/designSystem";
import "../cards/cards.css";
import "./hand.css";

/** What's waiting. It says "nothing" only when Ops and Loops both answered with fresh data. */
const meta = {
  title: "Private homepage/TodayPanel",
  component: TodayPanel,
  parameters: { layout: "fullscreen" },
  args: { today: buildToday(BUSY), onRetry: fn() },
  decorators: [
    (Story) => (
      <div className="hand-page" data-theme="table">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TodayPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Busy: Story = {};
export const Nothing: Story = { args: { today: buildToday(CLEAR) } };
/** Suggestions are out of the count, on one quiet row. */
export const WithSuggestions: Story = { args: { today: buildToday(SUGGESTING) } };
export const OnlySuggestions: Story = { args: { today: buildToday(ONLY_SUGGESTIONS) } };
export const Loading: Story = { args: { today: buildToday(LOADING) } };
export const EverythingDown: Story = { args: { today: buildToday(ALL_DOWN) } };
export const OneSourceDown: Story = { args: { today: buildToday({ ...CLEAR, ops: ALL_DOWN.ops }) } };
export const LastAnswer: Story = {
  args: { today: buildToday({ ...BUSY, loops: { ...BUSY.loops, status: "failed" } }) },
};
