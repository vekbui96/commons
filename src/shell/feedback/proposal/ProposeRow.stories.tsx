import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProposeRow } from "./ProposeRow";
import "./proposal.css";

/** The dashed last row of the Private and Public tabs. */
const meta = {
  title: "Feedback/ProposeRow",
  component: ProposeRow,
  decorators: [
    (Story) => (
      <ul className="ui-list">
        <Story />
      </ul>
    ),
  ],
  args: { visibility: "private" },
} satisfies Meta<typeof ProposeRow>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PrivateTab: Story = {};
export const PublicTab: Story = { args: { visibility: "public" } };
