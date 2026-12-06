import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { DealCard } from "./DealCard";
import { inConsulting, sample, STORY_TODAY } from "./storyKit";

const { deal } = sample();

/** One deal on the pipeline: next step flagged when overdue, due today or missing; "Move to" any stage. */
const meta = {
  title: "Apps/Consulting/DealCard",
  component: DealCard,
  decorators: [inConsulting],
  args: { deal: deal("Booking system"), today: STORY_TODAY, onOpen: fn(), onMove: fn() },
  render: (args) => (
    <div style={{ maxWidth: "20rem" }}>
      <DealCard {...args} />
    </div>
  ),
} satisfies Meta<typeof DealCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Upcoming: Story = {};
export const Overdue: Story = { args: { deal: deal("Online shop") } };
export const DueToday: Story = { args: { deal: deal("Website refresh") } };
export const NoNextStep: Story = { args: { deal: deal("Inventory sheet cleanup") } };
export const Lost: Story = { args: { deal: deal("Order form") } };
export const Moving: Story = { args: { busy: true } };
