import type { Meta, StoryObj } from "@storybook/react-vite";
import { Consulting } from "./App";
import { makeApi } from "./api";
import { STORY_TODAY, withFakeApi } from "./storyKit";

/** The whole tab against the in-memory fake API (made-up clients): overview, a client, a deal. */
const meta = {
  title: "Apps/Consulting/Pages",
  component: Consulting,
  args: { api: makeApi(""), today: STORY_TODAY },
  beforeEach: withFakeApi,
  parameters: { route: "/apps/consulting" },
} satisfies Meta<typeof Consulting>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Overview: Story = {};
export const Clients: Story = { parameters: { route: "/apps/consulting?view=clients" } };
// The fake's ids are a counter: cl_..01 is the first client, dl_..06 its active deal.
export const Client: Story = { parameters: { route: "/apps/consulting?client=cl_0000000000000001" } };
export const Deal: Story = { parameters: { route: "/apps/consulting?deal=dl_0000000000000006" } };
