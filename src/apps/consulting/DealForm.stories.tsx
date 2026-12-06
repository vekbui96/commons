import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { DealForm } from "./DealForm";
import { inConsulting, sample, saved } from "./storyKit";

const { clients } = sample();

/** A new deal: client, title, optional value, starting stage, next step. */
const meta = {
  title: "Apps/Consulting/DealForm",
  component: DealForm,
  decorators: [inConsulting],
  args: { clients, onSave: saved(), onCancel: fn() },
} satisfies Meta<typeof DealForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PickClient: Story = {};
export const OnClientPage: Story = { args: { clientId: clients[0]!.id } };
export const NoClientsYet: Story = { args: { clients: [] } };
