import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { PlansBoard } from "./PlansBoard";
import { inPlans, samplePlans } from "./storyKit";
import type { StatusCounts } from "./types";

const plans = samplePlans().map((p) => p.summary);
const statuses: StatusCounts = { idea: 1, approved: 1, "in-progress": 1, done: 1, parked: 1, none: 1 };

/** Every plan as a card: status, date, phase, open questions; filter chips by status. */
const meta = {
  title: "Apps/Plans/PlansBoard",
  component: PlansBoard,
  decorators: [inPlans],
  args: { plans, statuses, filter: "all", onFilter: fn() },
} satisfies Meta<typeof PlansBoard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const All: Story = {};
export const FilteredApproved: Story = { args: { filter: "approved" } };
export const NothingMatches: Story = { args: { plans: [], filter: "parked" } };
