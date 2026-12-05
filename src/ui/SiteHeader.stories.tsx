import type { Meta, StoryObj } from "@storybook/react-vite";
import { SiteHeader } from "./SiteHeader";
import { SiteMark } from "./SiteMark";

const meta = {
  title: "UI/SiteHeader",
  component: SiteHeader,
  parameters: { layout: "fullscreen" },
  args: {
    start: (
      <a href="#sample" className="ui-header__pill">
        Commons
      </a>
    ),
    end: <SiteMark privateSite />,
  },
} satisfies Meta<typeof SiteHeader>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithTitleRow: Story = {
  args: { children: <h1 className="ui-header__title">Sample app</h1> },
};
export const PublicSite: Story = { args: { end: undefined } };
