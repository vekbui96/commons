import { defineApp } from "@/registry/types";

export default defineApp({
  id: "3d-studio",
  name: "3D studio",
  description:
    "Turn a description or a photo of a sketch into a printable model, with sliders for its sizes.",
  icon: "◭",
  tint: "steel",
  kind: "internal",
  visibility: "private",
  wide: true,
});
