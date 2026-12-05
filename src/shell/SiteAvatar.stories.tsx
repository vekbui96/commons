import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { SiteAvatar } from "./SiteAvatar";
import "./home.css";

const meta = {
  title: "Shell/SiteAvatar",
  component: SiteAvatar,
  args: { privateSite: true },
} satisfies Meta<typeof SiteAvatar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Private: Story = {};
export const Guest: Story = { args: { privateSite: false } };
/** A named visitor on the public site: a button that opens "Who's visiting?". */
export const NamedVisitor: Story = { args: { privateSite: false, label: "Sam", onActivate: fn() } };
