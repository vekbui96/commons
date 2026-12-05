import type { Meta, StoryObj } from "@storybook/react-vite";
import { SiteMark } from "./SiteMark";

const meta = {
  title: "UI/SiteMark",
  component: SiteMark,
  args: { privateSite: true },
} satisfies Meta<typeof SiteMark>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Private: Story = {};
/** The public site shows nothing. */
export const Public: Story = { args: { privateSite: false } };
