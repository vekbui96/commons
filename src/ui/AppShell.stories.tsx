import type { Meta, StoryObj } from "@storybook/react-vite";
import { AppShell } from "./AppShell";
import { Button } from "./Button";
import { Card } from "./Card";

const meta = {
  title: "UI/AppShell",
  component: AppShell,
  parameters: { layout: "fullscreen", route: "/apps/sample" },
  args: {
    title: "Sample app",
    description: "One line under the top bar, saying what this app does.",
    children: (
      <Card>
        <p style={{ margin: 0 }}>The app's content sits in one column.</p>
        <p>
          <Button>Do the main thing</Button>
        </p>
      </Card>
    ),
  },
} satisfies Meta<typeof AppShell>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Wide: Story = { args: { wide: true, title: "A wide app (tables, diagrams)" } };
export const LongTitle: Story = { args: { title: "An app name long enough to wrap on a phone screen" } };
export const Empty: Story = {
  args: { description: undefined, children: <p style={{ color: "var(--text-muted)" }}>Nothing here yet.</p> },
};
