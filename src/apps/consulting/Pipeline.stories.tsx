import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Pipeline } from "./Pipeline";
import { inConsulting, sample, STORY_TODAY } from "./storyKit";

const { deals } = sample();

/** The pipeline: a board by stage on desktop, a list grouped by stage on a phone; closed deals folded below. */
const meta = {
  title: "Apps/Consulting/Pipeline",
  component: Pipeline,
  decorators: [inConsulting],
  args: { deals, today: STORY_TODAY, onOpen: fn(), onMove: fn() },
} satisfies Meta<typeof Pipeline>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Board: Story = {};
export const Empty: Story = { args: { deals: [] } };
