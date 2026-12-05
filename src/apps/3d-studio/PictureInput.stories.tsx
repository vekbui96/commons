import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { PictureInput } from "./PictureInput";
import { sampleSketchSvg } from "./fakeStudio";
import { inStudio } from "./storyKit";

const sketch = `data:image/svg+xml,${encodeURIComponent(sampleSketchSvg())}`;

/** Pictures for a new 3D studio project: drop, paste, choose files, or the phone's camera; with Ve's hint. */
const meta = {
  title: "Apps/3D studio/PictureInput",
  component: PictureInput,
  decorators: [inStudio],
  args: { pictures: [], onAdd: fn(), onRemove: fn(), disabled: false },
} satisfies Meta<typeof PictureInput>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const WithPictures: Story = {
  args: {
    pictures: [
      { key: "a", src: sketch, name: "Sample sketch" },
      { key: "b", src: sketch, name: "Second sketch" },
    ],
  },
};
/** Three is the limit: the add buttons turn off. */
export const Full: Story = {
  args: {
    pictures: ["a", "b", "c"].map((key) => ({ key, src: sketch, name: `Sketch ${key}` })),
  },
};
export const Disabled: Story = { args: { disabled: true } };
