import type { Meta, StoryObj } from "@storybook/react-vite";
import { SummaryStrip } from "./SummaryStrip";
import { inConsulting, sample } from "./storyKit";

const { summary } = sample();

/** The numbers at the top of the tab: open deals + value, hours this month, money owed; and the backup note. */
const meta = {
  title: "Apps/Consulting/SummaryStrip",
  component: SummaryStrip,
  decorators: [inConsulting],
  args: { summary },
} satisfies Meta<typeof SummaryStrip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NoOffsiteBackup: Story = {};
export const BackedUpOffsite: Story = {
  args: { summary: { ...summary, backup: { ...summary.backup, offsite: true } } },
};
export const Empty: Story = {
  args: {
    summary: {
      ...summary,
      openDeals: 0,
      openValueCents: 0,
      minutesThisMonth: 0,
      minutesThisWeek: 0,
      owedCents: 0,
      paidThisMonthCents: 0,
    },
  },
};
