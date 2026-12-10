import type { Meta, StoryObj } from "@storybook/react-vite";
import { Home } from "./App";
import { createFakeHome } from "./fakeHome";

/** The whole app against the in-memory fake (MADE-UP devices): live, the hub states, errors, activity. */
const meta = {
  title: "Apps/Home/Pages",
  component: Home,
  args: { api: createFakeHome().api },
  parameters: { route: "/apps/home" },
} satisfies Meta<typeof Home>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Live: Story = {};
export const HubUnreachable: Story = { args: { api: createFakeHome({ mode: "unreachable" }).api } };
export const HubAuthFailed: Story = { args: { api: createFakeHome({ mode: "auth_failed" }).api } };
export const NotConfigured: Story = { args: { api: createFakeHome({ mode: "not_configured" }).api } };
export const NoDevices: Story = { args: { api: createFakeHome({ mode: "empty" }).api } };
/** Every action answers 429 rate_limited (Retry-After 20): try a switch. */
export const ActionsRateLimited: Story = {
  args: {
    api: createFakeHome({ actionError: { status: 429, code: "rate_limited", retryAfterSec: 20 } }).api,
  },
};
export const StreamKeepsFailing: Story = { args: { api: createFakeHome({ streamFails: true }).api } };
export const RecentActivity: Story = { parameters: { route: "/apps/home?view=activity" } };
