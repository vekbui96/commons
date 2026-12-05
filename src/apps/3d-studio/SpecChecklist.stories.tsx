import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { SpecChecklist, type SpecChecklistProps } from "./SpecChecklist";
import { inStudio, sampleSpec } from "./storyKit";

/** Keeps the edits, like the app does. */
function Live(props: SpecChecklistProps) {
  const [spec, setSpec] = useState(props.spec);
  return <SpecChecklist {...props} spec={spec} onChange={setSpec} />;
}

/** The spec checklist read from a picture: each measurement's source badge, inline edits, missing ones highlighted. */
const meta = {
  title: "Apps/3D studio/SpecChecklist",
  component: SpecChecklist,
  decorators: [inStudio],
  render: (args) => <Live {...args} />,
  args: { spec: sampleSpec(), onChange: fn(), onContinue: fn(), onSave: fn() },
} satisfies Meta<typeof SpecChecklist>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Two missing values: Continue warns and stays. */
export const WithMissing: Story = {};
export const AllKnown: Story = {
  args: {
    spec: sampleSpec({
      questions: [],
      measurements: sampleSpec().measurements.map((m) =>
        m.value === null ? { ...m, value: 10, source: "from-user" } : m,
      ),
    }),
  },
};
export const NothingFound: Story = {
  args: { spec: sampleSpec({ parts: [], features: [], measurements: [], questions: [], summary: "" }) },
};
export const Busy: Story = { args: { busy: true, note: "Saved." } };
