import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { samplePreviewSvg } from "./fakeStudio";
import { VersionHistory, type VersionHistoryProps } from "./VersionHistory";
import { inStudio, sampleVersions } from "./storyKit";
import type { VersionSummary } from "./types";

const full = sampleVersions();
const summaries: VersionSummary[] = full.map((v) => ({
  id: v.id,
  n: v.n,
  origin: v.origin,
  round: v.round,
  renderStatus: v.render?.status ?? null,
  reviewVerdict: v.review?.status ?? null,
  previewRenderId: v.id,
  createdAt: v.createdAt,
}));
const details = Object.fromEntries(full.map((v) => [v.id, v]));
const valuesOf = (id: string) => details[id]?.values ?? {};

function Live(props: VersionHistoryProps) {
  const [selected, setSelected] = useState(props.selected);
  return <VersionHistory {...props} selected={selected} onSelect={setSelected} />;
}

/** Every version, newest first: pick one, or compare two (settings and pictures side by side). */
const meta = {
  title: "Apps/3D studio/VersionHistory",
  component: VersionHistory,
  decorators: [inStudio],
  render: (args) => <Live {...args} />,
  args: {
    versions: summaries,
    details,
    selected: summaries.at(-1)?.id ?? null,
    onSelect: fn(),
    now: Date.parse("2026-12-05T12:30:00.000Z"),
    previewSrc: (id: string) =>
      `data:image/svg+xml,${encodeURIComponent(samplePreviewSvg("iso", valuesOf(id)))}`,
  },
} satisfies Meta<typeof VersionHistory>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Rendering: Story = {
  args: {
    versions: [
      ...summaries,
      { ...summaries.at(-1)!, id: "stv_new", n: 3, origin: "refine", renderStatus: "rendering" },
    ],
  },
};
export const OneVersion: Story = { args: { versions: summaries.slice(0, 1) } };
