import type { Meta, StoryObj } from "@storybook/react-vite";
import { Card } from "./Card";

const meta = {
  title: "UI/Card",
  component: Card,
  args: {
    children: (
      <>
        <h3 style={{ marginTop: 0 }}>Sample card</h3>
        <p style={{ marginBottom: 0 }}>
          A surface panel for one group of content. Never put a card in a card.
        </p>
      </>
    ),
  },
} satisfies Meta<typeof Card>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const AsSection: Story = { args: { as: "section", "aria-label": "Sample section" } };
export const Empty: Story = {
  args: { children: <p style={{ margin: 0, color: "var(--text-muted)" }}>Nothing here yet.</p> },
};
