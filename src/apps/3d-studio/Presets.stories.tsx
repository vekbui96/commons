import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { paramDefaults } from "./model";
import { Presets } from "./Presets";
import { SAMPLE_PARAMS, inStudio } from "./storyKit";

const values = paramDefaults(SAMPLE_PARAMS);

/** Named sets of slider values: save the current ones, apply one later. */
const meta = {
  title: "Apps/3D studio/Presets",
  component: Presets,
  decorators: [inStudio],
  args: {
    presets: [
      {
        id: "sts_a",
        name: "Tablet",
        values: { ...values, width: 120, depth: 100 },
        createdAt: "2026-12-05T12:00:00.000Z",
      },
      { id: "sts_b", name: "Default", values, createdAt: "2026-12-05T12:00:00.000Z" },
    ],
    values,
    onSave: fn(),
    onApply: fn(),
    onDelete: fn(),
  },
} satisfies Meta<typeof Presets>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const None: Story = { args: { presets: [] } };
