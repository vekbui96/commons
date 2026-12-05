import type { Meta, StoryObj } from "@storybook/react-vite";
import { AppMark } from "./AppMark";
import { APP_TINTS } from "./tints";

const meta = {
  title: "UI/AppMark",
  component: AppMark,
  args: { icon: "U", tint: "cobalt" },
  argTypes: { tint: { control: "select", options: APP_TINTS } },
} satisfies Meta<typeof AppMark>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const SymbolIcon: Story = { args: { icon: "◎", tint: "slate" } };
/** Every tint, the fixed set from tints.ts. */
export const AllTints: Story = {
  render: () => (
    <div style={{ display: "flex", gap: "var(--space-3)" }}>
      {APP_TINTS.map((tint) => (
        <AppMark key={tint} icon={tint.slice(0, 1).toUpperCase()} tint={tint} />
      ))}
    </div>
  ),
};
