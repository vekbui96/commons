import type { Meta, StoryObj } from "@storybook/react-vite";
import { Route, Routes } from "react-router-dom";
import { SAMPLE_APPS, SAMPLE_TABS } from "@/storybook/fixtures";
import { Home, type HomeProps } from "./Home";

/** The homepage with sample apps and tabs (header, tab carousel, app rows, theme footer). */
function HomeAt(props: HomeProps) {
  return (
    <Routes>
      <Route path="/" element={<Home {...props} />} />
      <Route path="/tab/:tabId" element={<Home {...props} />} />
    </Routes>
  );
}

const meta = {
  title: "Shell/Home",
  component: HomeAt,
  parameters: { layout: "fullscreen", route: "/tab/public" },
  args: { apps: SAMPLE_APPS, tabs: SAMPLE_TABS },
} satisfies Meta<typeof HomeAt>;
export default meta;
type Story = StoryObj<typeof meta>;

export const PublicTab: Story = {};
export const PrivateTab: Story = { parameters: { route: "/tab/private" } };
export const Empty: Story = { args: { apps: [] } };
export const NoTabs: Story = { args: { tabs: [] } };
