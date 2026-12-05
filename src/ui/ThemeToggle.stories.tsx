import type { Meta, StoryObj } from "@storybook/react-vite";
import { ThemeToggle } from "./ThemeToggle";

/**
 * The site's own light / dark / system switch. In Storybook the toolbar's
 * Theme menu sets the same <html data-theme>; clicking here changes it too
 * (and remembers it in this browser, like on the site).
 */
const meta = {
  title: "UI/ThemeToggle",
  component: ThemeToggle,
} satisfies Meta<typeof ThemeToggle>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
