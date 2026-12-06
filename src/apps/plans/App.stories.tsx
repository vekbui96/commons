import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plans } from "./App";
import { makeApi } from "./api";
import { withFakeApi } from "./storyKit";

/** The whole app against the in-memory fake API (made-up plans): board, a plan, the map, and the error states. */
const meta = {
  title: "Apps/Plans/Pages",
  component: Plans,
  args: { api: makeApi("") },
  beforeEach: withFakeApi(),
  parameters: { route: "/apps/plans" },
} satisfies Meta<typeof Plans>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Board: Story = {};
export const Plan: Story = { parameters: { route: "/apps/plans?plan=2026-12-01-garden-watering" } };
export const Map: Story = { parameters: { route: "/apps/plans?view=map" } };
export const PlansNotReady: Story = { beforeEach: withFakeApi({ plans: "not_ready" }) };
export const MapInvalid: Story = {
  beforeEach: withFakeApi({ map: "invalid" }),
  parameters: { route: "/apps/plans?view=map" },
};
