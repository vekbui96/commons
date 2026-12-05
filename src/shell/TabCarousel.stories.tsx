import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { SAMPLE_TABS } from "@/storybook/fixtures";
import type { TabDefinition } from "@/tabs/types";
import { TabCarousel } from "./TabCarousel";
import "./home.css";

function Demo({
  tabs,
  badges,
  width,
}: {
  tabs: TabDefinition[];
  badges?: Record<string, number>;
  width?: number;
}) {
  const [selected, setSelected] = useState(tabs[0]?.id);
  return (
    <div style={{ maxWidth: width }}>
      <TabCarousel
        tabs={tabs}
        selectedId={selected}
        onSelect={(t) => setSelected(t.id)}
        panelId="sample-panel"
        badges={badges}
      />
    </div>
  );
}

const many: TabDefinition[] = [
  ...SAMPLE_TABS,
  ...["One", "Two", "Three", "Four", "Five"].map((label, i): TabDefinition => ({
    id: `extra-${i}`,
    label: `Extra ${label}`,
    icon: "grid",
    order: 60 + i,
    visibility: "public",
    kind: "apps",
    filter: { appVisibility: "public" },
  })),
];

const meta = {
  title: "Shell/TabCarousel",
  component: Demo,
  args: { tabs: SAMPLE_TABS },
} satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
/** A chip count (hidden at 0). */
export const WithBadge: Story = { args: { badges: { "sample-panel": 3, "sample-people": 0 } } };
/** More chips than fit: sideways scroll with ‹ › on pointer devices. */
export const Overflowing: Story = { args: { tabs: many, width: 360 } };
export const OneTab: Story = { args: { tabs: SAMPLE_TABS.slice(0, 1) } };
