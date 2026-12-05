import type { Meta, StoryObj } from "@storybook/react-vite";
import { Field } from "./Field";
import { Input, Select } from "./Input";

const meta = {
  title: "UI/Field",
  component: Field,
  args: { label: "Distance", children: <Input placeholder="e.g. 12" inputMode="decimal" /> },
} satisfies Meta<typeof Field>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithHint: Story = { args: { hint: "In kilometres." } };
export const WithError: Story = {
  args: { hint: "In kilometres.", error: "Enter a number.", children: <Input defaultValue="twelve" /> },
};
export const Disabled: Story = { args: { children: <Input disabled defaultValue="12" /> } };
export const WithSelect: Story = {
  args: {
    label: "Unit",
    children: (
      <Select defaultValue="km">
        <option value="km">Kilometres</option>
        <option value="mi">Miles</option>
      </Select>
    ),
  },
};
