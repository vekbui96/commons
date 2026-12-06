import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { ClientList } from "./ClientList";
import { inConsulting, sample } from "./storyKit";

const { clients } = sample();

/** Every client by name with their open deals. */
const meta = {
  title: "Apps/Consulting/ClientList",
  component: ClientList,
  decorators: [inConsulting],
  args: { clients, onOpen: fn() },
} satisfies Meta<typeof ClientList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Clients: Story = {};
export const Empty: Story = { args: { clients: [] } };
