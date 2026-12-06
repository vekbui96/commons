import type { Meta, StoryObj } from "@storybook/react-vite";
import { TimeEntryForm } from "./TimeEntryForm";
import { inConsulting, saved, STORY_TODAY } from "./storyKit";

/** Quick time entry: hours (1.5 or 1:30), sent as whole minutes. */
const meta = {
  title: "Apps/Consulting/TimeEntryForm",
  component: TimeEntryForm,
  decorators: [inConsulting],
  args: { today: STORY_TODAY, onAdd: saved() },
} satisfies Meta<typeof TimeEntryForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
