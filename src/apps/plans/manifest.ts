import { defineApp } from "@/registry/types";

export default defineApp({
  id: "plans",
  name: "Plans",
  description:
    "Every plan with its status and open questions, and a map of how the whole setup fits together.",
  icon: "▦",
  tint: "indigo",
  kind: "internal",
  visibility: "private",
  wide: true,
});
