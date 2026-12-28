import type { Meta, StoryObj } from "@storybook/react-vite";
import { AppFrame } from "./AppFrame";

/** The frame of the public site's app pages: the homepage's table and card, then a calm sheet. */
const meta = {
  title: "Public homepage/AppFrame",
  component: AppFrame,
  parameters: { layout: "fullscreen", route: "/apps/units" },
  args: {
    appId: "units",
    title: "Units",
    description: "Quick conversions: length, weight and temperature.",
    children: (
      <>
        <h2>A heading</h2>
        <p>The app goes here.</p>
      </>
    ),
  },
} satisfies Meta<typeof AppFrame>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WideWithLongName: Story = {
  args: { appId: "agent-loops", title: "Agentic Workflow: How My Agents Ship", wide: true },
};
export const NoCard: Story = { args: { title: "Not here", appId: undefined, description: undefined } };
