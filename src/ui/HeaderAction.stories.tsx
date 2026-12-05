import { useEffect } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { HeaderAction } from "./HeaderAction";
import { setHeaderAction } from "./headerActionStore";

/**
 * The slot at the end of the header that a build module fills (the private
 * build puts its feedback button there). Empty by default.
 */
function SampleAction() {
  return (
    <button type="button" className="ui-header__pill">
      Sample action
    </button>
  );
}

function WithAction({ on }: { on: boolean }) {
  useEffect(() => {
    setHeaderAction(on ? SampleAction : null);
    return () => setHeaderAction(null);
  }, [on]);
  return (
    <div style={{ display: "flex", gap: "var(--space-2)", alignItems: "center", minHeight: 44 }}>
      <HeaderAction />
      {!on && <span style={{ color: "var(--text-muted)" }}>(empty: renders nothing)</span>}
    </div>
  );
}

const meta = {
  title: "UI/HeaderAction",
  component: WithAction,
  args: { on: true },
} satisfies Meta<typeof WithAction>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Filled: Story = {};
export const Empty: Story = { args: { on: false } };
