import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { LostReasonDialog } from "./LostReasonDialog";

/** Marking a deal lost: one tap on a reason (an optional note first). A sheet on a phone. */
const meta = {
  title: "Apps/Consulting/LostReasonDialog",
  component: LostReasonDialog,
  args: { dealTitle: "Booking system", onConfirm: fn(), onCancel: fn() },
} satisfies Meta<typeof LostReasonDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {};
