import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { EngagementForm } from "./EngagementForm";
import { inConsulting, saved, STORY_TODAY } from "./storyKit";

/** Start an engagement on an active deal: hourly rate or fixed total, dates. */
const meta = {
  title: "Apps/Consulting/EngagementForm",
  component: EngagementForm,
  decorators: [inConsulting],
  args: { dealTitle: "Website refresh", today: STORY_TODAY, onCreate: saved(), onCancel: fn() },
} satisfies Meta<typeof EngagementForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const New: Story = {};
