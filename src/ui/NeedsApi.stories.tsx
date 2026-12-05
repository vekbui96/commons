import type { Meta, StoryObj } from "@storybook/react-vite";
import { resetReachability } from "@/api/client";
import { json, mockFetch } from "@/storybook/mockFetch";
import { Card } from "./Card";
import { NeedsApi } from "./NeedsApi";

const health = { ok: true, service: "commons", db: "ok", schemaVersion: 1, apps: [] };
const feature = (
  <Card>
    <p style={{ margin: 0 }}>A feature that needs the API (sample).</p>
  </Card>
);

const meta = {
  title: "UI/NeedsApi",
  component: NeedsApi,
  args: { base: "", children: feature },
  beforeEach: () => resetReachability(),
} satisfies Meta<typeof NeedsApi>;
export default meta;
type Story = StoryObj<typeof meta>;

/** The API answered: the feature shows. */
export const Reachable: Story = {
  beforeEach: () => mockFetch([{ match: /\/api\/health$/, answer: json(health) }]),
};
/** Still asking: a quiet line. */
export const Checking: Story = {
  beforeEach: () => mockFetch([{ match: /\/api\/health$/, answer: "hang" }]),
};
/** Off the tailnet: a quiet hint, never an error. */
export const Unreachable: Story = {
  beforeEach: () => mockFetch([{ match: /\/api\/health$/, answer: "offline" }]),
};
/** The public build has no API at all. */
export const NoBackend: Story = { args: { base: null } };
