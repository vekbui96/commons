import type { Meta, StoryObj } from "@storybook/react-vite";
import { NextStepForm } from "./NextStepForm";
import { inConsulting, saved } from "./storyKit";

/** A deal's next step: text and date (both needed, or the deal is flagged). */
const meta = {
  title: "Apps/Consulting/NextStepForm",
  component: NextStepForm,
  decorators: [inConsulting],
  args: { nextStep: "Send the proposal", nextDate: "2026-12-08", onSave: saved() },
} satisfies Meta<typeof NextStepForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Filled: Story = {};
export const Missing: Story = { args: { nextStep: null, nextDate: null } };
