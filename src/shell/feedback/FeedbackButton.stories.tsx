import type { Meta, StoryObj } from "@storybook/react-vite";
import { FeedbackButton } from "./FeedbackButton";
import { setFeedbackActive } from "./store";
import "./feedback.css";

/** "Live feedback" in the private header: toggles feedback mode (pressed while on). */
const meta = {
  title: "Feedback/FeedbackButton",
  component: FeedbackButton,
} satisfies Meta<typeof FeedbackButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Off: Story = { beforeEach: () => setFeedbackActive(false) };
export const On: Story = {
  beforeEach: () => {
    setFeedbackActive(true);
    return () => setFeedbackActive(false);
  },
};
