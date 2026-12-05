import type { Meta, StoryObj } from "@storybook/react-vite";
import { sampleStl } from "./fakeStudio";
import { StlViewer } from "./StlViewer";
import { inStudio } from "./storyKit";

/** The three.js STL viewer: drag to orbit, zoom, reset, and a two-click measure tool. Loads three.js lazily. */
const meta = {
  title: "Apps/3D studio/StlViewer",
  component: StlViewer,
  decorators: [inStudio],
  args: { stl: sampleStl(), label: "Sample phone stand" },
} satisfies Meta<typeof StlViewer>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Rerendering: Story = { args: { busy: "Re-rendering…" } };
export const NoModelYet: Story = { args: { stl: null } };
/** A browser without WebGL: the view says so and points at the preview pictures. */
export const NoWebGL: Story = { args: { loadViewer: () => Promise.reject(new Error("no WebGL")) } };
