import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { ProfileProvider } from "@/profiles/useProfile";
import type { ProfilesConfig } from "@/profiles/types";
import { mockFetch } from "@/storybook/mockFetch";
import { ProfileDialog } from "./ProfileDialog";

/** Made-up visitors. */
const config: ProfilesConfig = {
  version: 1,
  guest: { apps: ["sample-site"] },
  profiles: [{ id: "sam", name: "Sam", aliases: [], inheritsGuest: true, apps: ["sample-units"] }],
};

const meta = {
  title: "Shell/ProfileDialog",
  component: ProfileDialog,
  args: { onClose: fn() },
  // The published profiles file is "offline" here: the sample config stays.
  beforeEach: () => mockFetch([]),
  decorators: [
    (Story) => (
      <ProfileProvider config={config} enabled available={["sample-site", "sample-units"]}>
        <Story />
      </ProfileProvider>
    ),
  ],
} satisfies Meta<typeof ProfileDialog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** "Who's visiting?" for a guest. */
export const Open: Story = {};
