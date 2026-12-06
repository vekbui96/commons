import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { ClientForm } from "./ClientForm";
import { inConsulting, sample, saved } from "./storyKit";

const { clients } = sample();

/** A client's details: name, company, how they found Ve, contact details. */
const meta = {
  title: "Apps/Consulting/ClientForm",
  component: ClientForm,
  decorators: [inConsulting],
  args: { onSave: saved(), onCancel: fn() },
} satisfies Meta<typeof ClientForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const New: Story = {};
export const Edit: Story = { args: { client: clients[2]! } };
