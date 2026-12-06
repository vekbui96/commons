import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { InvoiceList } from "./InvoiceList";
import { inConsulting, sample, saved, STORY_TODAY } from "./storyKit";

const { invoices } = sample();

/** Tracked invoices (sent from a real invoicing tool): number, issued, amount, paid date. */
const meta = {
  title: "Apps/Consulting/InvoiceList",
  component: InvoiceList,
  decorators: [inConsulting],
  args: { invoices, today: STORY_TODAY, onAdd: saved(), onMarkPaid: fn(), onDelete: fn() },
} satisfies Meta<typeof InvoiceList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PaidAndUnpaid: Story = {};
export const None: Story = { args: { invoices: [] } };
