import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn, userEvent, within } from "storybook/test";
import { FindDialog } from "./FindDialog";
import { SAMPLE_CARDS } from "./fixtures";
import "../cards/designSystem";
import "../cards/cards.css";
import "./hand.css";

/** Find an app by name or by what it does. Opened with `/` or the Find button. */
const meta = {
  title: "Private homepage/FindDialog",
  component: FindDialog,
  args: { cards: SAMPLE_CARDS, onClose: fn() },
} satisfies Meta<typeof FindDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {};
export const Filtered: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.type(within(canvasElement).getByRole("searchbox"), "plan");
  },
};
export const NoMatch: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.type(within(canvasElement).getByRole("searchbox"), "zebra");
  },
};
