import type { Meta, StoryObj } from "@storybook/react-vite";
import { PlanView } from "./PlanPage";
import { inPlans, samplePlans } from "./storyKit";

const [garden, bike] = samplePlans();

/** A plan: open questions on top, decisions highlighted, tables, code and a Mermaid diagram. */
const meta = {
  title: "Apps/Plans/PlanView",
  component: PlanView,
  decorators: [inPlans],
  args: { plan: garden!.summary, markdown: garden!.markdown, docs: garden!.docs.map((d) => d.ref) },
} satisfies Meta<typeof PlanView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Full: Story = {};
export const Short: Story = { args: { plan: bike!.summary, markdown: bike!.markdown, docs: [] } };
