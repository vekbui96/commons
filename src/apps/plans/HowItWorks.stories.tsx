import type { Meta, StoryObj } from "@storybook/react-vite";
import { HowItWorks } from "./HowItWorks";
import { inPlans, sampleMap } from "./storyKit";

/** The system map (made-up parts): boxes by group, details on click, flows step by step. */
const meta = {
  title: "Apps/Plans/HowItWorks",
  component: HowItWorks,
  decorators: [inPlans],
  args: { map: sampleMap() },
} satisfies Meta<typeof HowItWorks>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Map: Story = {};
export const NodePicked: Story = { args: { initialNode: "api" } };
export const Flow: Story = { args: { initialFlow: "water-now" } };
