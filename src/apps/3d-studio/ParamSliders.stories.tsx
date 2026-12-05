import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { paramDefaults } from "./model";
import { ParamSliders, type ParamSlidersProps } from "./ParamSliders";
import { SAMPLE_PARAMS, inStudio } from "./storyKit";
import type { Param } from "./types";

function Live(props: ParamSlidersProps) {
  const [values, setValues] = useState(props.values);
  return (
    <ParamSliders
      {...props}
      values={values}
      onChange={(v) => {
        setValues(v);
        props.onChange(v);
      }}
    />
  );
}

const extra: Param[] = [
  {
    name: "finish",
    type: "choice",
    default: "round",
    min: null,
    max: null,
    step: null,
    unit: null,
    label: "Edge finish",
    group: null,
    options: [
      { value: "round", label: "Rounded" },
      { value: "chamfer", label: "Chamfered" },
      { value: "sharp", label: "Sharp" },
    ],
  },
  {
    name: "label_text",
    type: "string",
    default: "DESK",
    min: null,
    max: null,
    step: null,
    unit: null,
    label: "Label",
    group: null,
    options: null,
  },
  {
    name: "holes",
    type: "number",
    default: 2,
    min: null,
    max: null,
    step: null,
    unit: null,
    label: null,
    group: null,
    options: null,
  },
];

/** The sliders panel, generated from the script's parameter schema (range, step, unit, label; booleans as checkboxes). */
const meta = {
  title: "Apps/3D studio/ParamSliders",
  component: ParamSliders,
  decorators: [inStudio],
  render: (args) => <Live {...args} />,
  args: { params: SAMPLE_PARAMS, values: paramDefaults(SAMPLE_PARAMS), onChange: fn() },
} satisfies Meta<typeof ParamSliders>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Rerendering: Story = { args: { status: "Rendering…" } };
/** Choices, text and a number with no range (a box, no slider). */
export const OtherTypes: Story = {
  args: {
    params: [...extra, ...SAMPLE_PARAMS.slice(0, 2)],
    values: paramDefaults([...extra, ...SAMPLE_PARAMS]),
  },
};
export const NoSettings: Story = { args: { params: [], values: {} } };
