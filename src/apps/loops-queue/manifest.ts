import { defineApp } from "@/registry/types";

export default defineApp({
  id: "loops-queue",
  name: "Loops & queue",
  description: "What each innovation loop is doing now, what's queued next, and how recent runs went.",
  icon: "⟳",
  tint: "indigo",
  kind: "internal",
  visibility: "private",
  wide: true,
});
