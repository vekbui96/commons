import type { Meta, StoryObj } from "@storybook/react-vite";
import { Nexus } from "./App";
import { createFakeNexus } from "./fakeNexus";

/** The whole page against the in-memory fake (MADE-UP devices and data). */
const fake = createFakeNexus();
const meta = {
  title: "Apps/Nexus/Pages",
  component: Nexus,
  args: { api: fake.api, now: fake.now },
  parameters: { route: "/apps/nexus" },
} satisfies Meta<typeof Nexus>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Devices: Story = {};
export const NotDeployed: Story = { args: { api: createFakeNexus({ mode: "not_deployed" }).api } };
export const Disabled: Story = { args: { api: createFakeNexus({ mode: "disabled" }).api } };
export const Empty: Story = { args: { api: createFakeNexus({ mode: "empty" }).api } };
export const Unreachable: Story = { args: { api: createFakeNexus({ mode: "offline" }).api } };
export const WritesFail: Story = {
  args: { api: createFakeNexus({ writeError: { status: 500, code: "internal_error" } }).api },
};
export const CharacterAndPrefs: Story = { parameters: { route: "/apps/nexus?view=character" } };
export const Tasks: Story = { parameters: { route: "/apps/nexus?view=tasks" } };
export const Memory: Story = { parameters: { route: "/apps/nexus?view=memory" } };
export const History: Story = { parameters: { route: "/apps/nexus?view=history" } };
export const Logs: Story = { parameters: { route: "/apps/nexus?view=logs" } };
