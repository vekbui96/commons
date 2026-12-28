import type { Meta, StoryObj } from "@storybook/react-vite";
import { Todo } from "./App";
import { createFakeTodo, SAMPLE } from "./fakeTodo";

/** The whole page against the in-memory fake (MADE-UP to-dos), on Sunday 27 December 2026. */
const clock = () => new Date(2026, 11, 27, 9, 30);
const long =
  "Call the dentist about moving the appointment to a morning in January, and ask whether they still need the old paperwork";
const meta = {
  title: "Apps/To do/Pages",
  component: Todo,
  args: { api: createFakeTodo(SAMPLE).api, clock },
  parameters: { route: "/apps/todo" },
} satisfies Meta<typeof Todo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Today: Story = {};
export const Empty: Story = { args: { api: createFakeTodo().api } };
export const Many: Story = {
  args: {
    api: createFakeTodo({
      items: Array.from({ length: 40 }, (_, i) => ({
        text: i % 7 === 3 ? long : `Sample to-do ${i + 1}`,
        day: i % 4 === 1 ? "2026-12-20" : "2026-12-27",
        ...(i % 5 === 4 ? { doneDay: "2026-12-27" } : {}),
      })),
    }).api,
  },
};
export const Tomorrow: Story = { parameters: { route: "/apps/todo?day=2026-12-28" } };
export const PastDay: Story = { parameters: { route: "/apps/todo?day=2026-12-26" } };
/** Add or tick something: it is taken back, said and offered again. */
export const SavesFail: Story = { args: { api: createFakeTodo(SAMPLE, "writes_offline").api } };
export const Unreachable: Story = { args: { api: createFakeTodo(SAMPLE, "offline").api } };
