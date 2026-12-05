import type { Meta, StoryObj } from "@storybook/react-vite";
import { PanelErrorBoundary } from "./PanelErrorBoundary";
import "./home.css";

function Broken(): never {
  throw new Error("sample failure (story)");
}

const meta = {
  title: "Shell/PanelErrorBoundary",
  component: PanelErrorBoundary,
  args: { children: <p>The tab's view rendered fine.</p> },
} satisfies Meta<typeof PanelErrorBoundary>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Healthy: Story = {};
/** A view that throws: a quiet line with Retry, never a blank page. */
export const Failed: Story = { args: { children: <Broken /> } };
