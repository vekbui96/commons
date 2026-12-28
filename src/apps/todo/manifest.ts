import { defineApp } from "@/registry/types";

export default defineApp({
  id: "todo",
  name: "To do",
  description: "Jot down today's to-dos and tick them off.",
  icon: "✓",
  tint: "cobalt",
  kind: "internal",
  visibility: "private",
});
