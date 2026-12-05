import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input, Select } from "./Input";

const meta = {
  title: "UI/Input",
  component: Input,
  args: { placeholder: "Type here", "aria-label": "Sample input" },
} satisfies Meta<typeof Input>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Filled: Story = { args: { defaultValue: "Sample text" } };
export const Disabled: Story = { args: { disabled: true, defaultValue: "Can't change this" } };
export const Invalid: Story = { args: { "aria-invalid": true, defaultValue: "not a number" } };
export const NumberInput: Story = { args: { type: "number", defaultValue: 42, className: "num" } };

/** The native select with the themed chevron (same file as Input). */
export const SelectDefault: Story = {
  name: "Select",
  render: () => (
    <Select aria-label="Sample select" defaultValue="b">
      <option value="a">Option A</option>
      <option value="b">Option B</option>
      <option value="c">Option C</option>
    </Select>
  ),
};
export const SelectDisabled: Story = {
  name: "Select (disabled)",
  render: () => (
    <Select aria-label="Sample select" disabled>
      <option>Option A</option>
    </Select>
  ),
};
