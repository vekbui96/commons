import type { Meta, StoryObj } from "@storybook/react-vite";
import { ReviewTimeline } from "./ReviewTimeline";
import { inStudio, sampleVersions } from "./storyKit";

/** Gemini's checks of the previews and the automatic fix rounds, as a short timeline. */
const meta = {
  title: "Apps/3D studio/ReviewTimeline",
  component: ReviewTimeline,
  decorators: [inStudio],
  args: { versions: sampleVersions() },
} satisfies Meta<typeof ReviewTimeline>;
export default meta;
type Story = StoryObj<typeof meta>;

/** First model sent back once, the fix passes. */
export const OneFixRound: Story = {};
export const Checking: Story = {
  args: { versions: [{ ...sampleVersions()[0]!, review: { status: "pending", fixes: [], notes: "" } }] },
};
export const YourChange: Story = {
  args: {
    versions: [
      ...sampleVersions(),
      {
        ...sampleVersions()[1]!,
        id: "stv_sample_refine",
        n: 3,
        origin: "refine",
        round: 0,
        note: "Round the back corners.",
        review: { status: "pass", fixes: [], notes: "Corners are rounded." },
      },
    ],
  },
};
export const None: Story = { args: { versions: [] } };
