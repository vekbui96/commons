import type { Meta, StoryObj } from "@storybook/react-vite";
import { StageHistory } from "./StageHistory";
import { inConsulting, sample } from "./storyKit";

const { history } = sample();

/** Every stage a deal went through, oldest first. */
const meta = {
  title: "Apps/Consulting/StageHistory",
  component: StageHistory,
  decorators: [inConsulting],
  args: { history },
} satisfies Meta<typeof StageHistory>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Won: Story = {};
export const Lost: Story = {
  args: {
    history: [
      ...history.slice(0, 1),
      { from: "lead", to: "lost", lostReason: "no_reply", at: "2026-12-04T15:00:00.000Z" },
    ],
  },
};
