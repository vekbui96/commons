import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { NotesTimeline } from "./NotesTimeline";
import { inConsulting, sample, saved } from "./storyKit";

const { notes, deal } = sample();
const site = deal("Website refresh");

/** A client's notes, newest first (calls, emails, meetings, decisions highlighted), with the add form. */
const meta = {
  title: "Apps/Consulting/NotesTimeline",
  component: NotesTimeline,
  decorators: [inConsulting],
  args: { notes, dealTitles: { [site.id]: site.title }, onAdd: saved(), onDelete: fn() },
} satisfies Meta<typeof NotesTimeline>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Timeline: Story = {};
export const Empty: Story = { args: { notes: [] } };
export const ReadOnly: Story = { args: { onAdd: undefined, onDelete: undefined } };
