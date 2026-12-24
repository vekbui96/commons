import type { Meta, StoryObj } from "@storybook/react-vite";
import { AllPageView } from "./AllPage";
import { SAMPLE_CARDS, SAMPLE_HAND } from "./fixtures";
import { setPins } from "./pins";

/** Every app by purpose, and which are in the hand on this device. */
const meta = {
  title: "Private homepage/AllPage",
  component: AllPageView,
  parameters: { layout: "fullscreen" },
  args: { cards: SAMPLE_CARDS },
  beforeEach: () => {
    setPins(SAMPLE_HAND);
    return () => setPins(null);
  },
} satisfies Meta<typeof AllPageView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
