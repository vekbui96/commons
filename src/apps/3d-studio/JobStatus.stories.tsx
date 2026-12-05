import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { JobStatus } from "./JobStatus";
import { inStudio } from "./storyKit";

const step = (kind: "spec" | "cad" | "render" | "review", started = true, extra = {}) => ({
  kind,
  round: 0,
  queuedAt: "2026-12-05T12:00:00.000Z",
  startedAt: started ? "2026-12-05T12:00:05.000Z" : null,
  waitReason: null,
  ...extra,
});

/** A project's job: queued (and why), the AI steps as they run, failed with the error and a retry. */
const meta = {
  title: "Apps/3D studio/JobStatus",
  component: JobStatus,
  decorators: [inStudio],
  args: { state: "modelling", step: step("cad"), onRetry: fn(), onCancel: fn() },
} satisfies Meta<typeof JobStatus>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Reading: Story = { args: { state: "reading", step: step("spec") } };
export const Queued: Story = { args: { state: "modelling", step: step("cad", false) } };
export const WaitingOnCap: Story = {
  args: { state: "modelling", step: step("cad", false, { waitReason: "daily_cap" }) },
};
export const Modelling: Story = {};
export const Rendering: Story = { args: { state: "rendering", step: step("render") } };
export const FixRound: Story = { args: { state: "modelling", step: step("cad", true, { round: 1 }) } };
export const Failed: Story = {
  args: { state: "failed", step: null, error: "openscad_error", failedStep: "render" },
};
export const Cancelled: Story = { args: { state: "failed", step: null, error: "cancelled" } };
