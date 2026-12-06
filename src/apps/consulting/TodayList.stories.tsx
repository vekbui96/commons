import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { TodayList } from "./TodayList";
import { inConsulting, sample, STORY_TODAY } from "./storyKit";

const { today } = sample();

/** "Today": overdue follow-ups, those due today, and open deals with no next step. */
const meta = {
  title: "Apps/Consulting/TodayList",
  component: TodayList,
  decorators: [inConsulting],
  args: { today, onOpen: fn() },
} satisfies Meta<typeof TodayList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Busy: Story = {};
export const AllClear: Story = {
  args: { today: { date: STORY_TODAY, overdue: [], dueToday: [], needsNextStep: [] } },
};
