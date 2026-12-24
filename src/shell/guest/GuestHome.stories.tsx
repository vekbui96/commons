import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProfileProvider } from "@/profiles/useProfile";
import { GuestHome } from "./GuestHome";
import { appsNamed, publicApps } from "./testApps";

/**
 * The public homepage: cards in a row on a wide screen, one over the other on a phone. Every public app
 * is in the profile here; the story's apps are the cards.
 */
const meta = {
  title: "Public homepage/GuestHome",
  component: GuestHome,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <ProfileProvider
        enabled
        config={{ version: 1, guest: { apps: publicApps.map((app) => app.manifest.id) }, profiles: [] }}
        available={publicApps.map((app) => app.manifest.id)}
      >
        <Story />
      </ProfileProvider>
    ),
  ],
} satisfies Meta<typeof GuestHome>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A guest's three cards. */
export const Guest: Story = { args: { apps: appsNamed("agent-loops", "portfolio", "home-server") } };
export const OneCard: Story = { args: { apps: appsNamed("portfolio") } };
export const FiveCards: Story = {
  args: { apps: appsNamed("cardlens", "agent-loops", "portfolio", "home-server", "units") },
};
export const EveryPublicApp: Story = { args: { apps: publicApps } };
export const NoCards: Story = { args: { apps: [] } };
