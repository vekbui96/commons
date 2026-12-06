import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { EngagementView } from "./EngagementView";
import { inConsulting, sample, saved, STORY_TODAY } from "./storyKit";

const { engagement, time, invoices } = sample();

/** One engagement: terms, totals, quick time entry and its entries, tracked invoices. */
const meta = {
  title: "Apps/Consulting/EngagementView",
  component: EngagementView,
  decorators: [inConsulting],
  args: {
    engagement,
    time,
    invoices,
    today: STORY_TODAY,
    onAddTime: saved(),
    onDeleteTime: fn(),
    onAddInvoice: saved(),
    onMarkPaid: fn(),
    onDeleteInvoice: fn(),
  },
} satisfies Meta<typeof EngagementView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Hourly: Story = {};
export const FixedPrice: Story = {
  args: {
    engagement: {
      ...engagement,
      billing: "fixed",
      rateCents: null,
      totalCents: 90000,
      endDate: "2026-12-20",
    },
    time: [],
    invoices: [],
  },
};
