import type { Meta, StoryObj } from "@storybook/react-vite";
import { NotFound } from "./NotFound";

const meta = {
  title: "Shell/NotFound",
  component: NotFound,
  parameters: { layout: "fullscreen", route: "/apps/missing" },
} satisfies Meta<typeof NotFound>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithHint: Story = { args: { hint: "That app isn't part of this view." } };
