import type { Meta, StoryObj } from "@storybook/react-vite";
import { lex } from "./lex";
import { Markdown } from "./Markdown";
import { inPlans, samplePlans } from "./storyKit";

const garden = samplePlans()[0]!;

/** Plan markdown rendered safely: raw HTML stays text, links stay in the app, decisions highlighted. */
const meta = {
  title: "Apps/Plans/Markdown",
  component: Markdown,
  decorators: [inPlans],
  args: { tokens: lex(garden.markdown), path: garden.summary.path },
} satisfies Meta<typeof Markdown>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SamplePlan: Story = {};
export const Elements: Story = {
  args: {
    tokens: lex(
      "## Heading\n\nText with **bold**, _italic_, `code` and ~~struck~~.\n\n> A quote.\n\n1. One\n2. Two\n   - nested\n\n---\n\n<div>raw html shows as text</div>\n",
    ),
  },
};
