import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { Toolbar } from "./Toolbar";
import "./feedback.css";

/** The sticky Live feedback toolbar: Mouse, Screenshot, Mobile, then Done and Leave. */
const meta = {
  title: "Feedback/Toolbar",
  component: Toolbar,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div style={{ minHeight: 200 }}>
        <Story />
      </div>
    ),
  ],
  args: {
    mode: "mouse",
    toggles: new Set<string>(),
    itemCount: 0,
    status: "",
    statusTone: "neutral",
    busy: false,
    onMode: fn(),
    onToggle: fn(),
    onDone: fn(),
    onLeave: fn(),
  },
} satisfies Meta<typeof Toolbar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const ScreenshotMode: Story = {
  args: { mode: "screenshot", status: "Drag a box over the page.", itemCount: 2 },
};
export const MobileOn: Story = { args: { toggles: new Set(["mobile"]), itemCount: 1 } };
/** Saving a capture. */
export const Busy: Story = { args: { busy: true, status: "Saving the screenshot…", itemCount: 3 } };
export const Saved: Story = { args: { status: "Saved item 3.", statusTone: "ok", itemCount: 3 } };
export const Problem: Story = {
  args: { status: "Can't reach the Commons API. Check you're on the tailnet.", statusTone: "warn" },
};
