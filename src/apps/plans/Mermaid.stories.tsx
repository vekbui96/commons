import type { Meta, StoryObj } from "@storybook/react-vite";
import { Mermaid } from "./Mermaid";
import { inPlans } from "./storyKit";

/** A ```mermaid block drawn as a diagram in the theme's colours (mermaid loads lazily). */
const meta = {
  title: "Apps/Plans/Mermaid",
  component: Mermaid,
  decorators: [inPlans],
  args: { code: "flowchart LR\n  A[Schedule] --> B{Rain?}\n  B -- no --> C[Water]\n  B -- yes --> D[Skip]" },
} satisfies Meta<typeof Mermaid>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Flowchart: Story = {};
export const Sequence: Story = {
  args: { code: "sequenceDiagram\n  Owner->>App: Water now\n  App->>API: POST\n  API-->>App: queued" },
};
export const SyntaxError: Story = { args: { code: "flowchart LR\n  A --> " } };
