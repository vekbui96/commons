import type { Meta, StoryObj } from "@storybook/react-vite";
import { SAMPLE_CARDS } from "./fixtures";
import { Hand } from "./Hand";
import "../cards/designSystem";
import "../cards/cards.css";
import "./hand.css";

/** The fan of cards. Swipe or tap on a phone; hover, Tab or the arrow keys elsewhere. Made-up apps. */
const meta = {
  title: "Private homepage/Hand",
  component: Hand,
  parameters: { layout: "fullscreen" },
  args: {
    cards: SAMPLE_CARDS,
    live: { "tab-ops": { n: 2, word: "in Ops" }, plans: { n: 5, word: "questions" } },
  },
  decorators: [
    (Story) => (
      <div className="hand-page" data-theme="table">
        <div className="hand-home__table">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof Hand>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NoLiveCounts: Story = { args: { live: {} } };
/** "Garden log" has no art of its own: its initial on shapes picked by its id. */
export const DefaultArt: Story = { args: { cards: SAMPLE_CARDS.slice(4, 5) } };
export const OneCard: Story = { args: { cards: SAMPLE_CARDS.slice(1, 2) } };
