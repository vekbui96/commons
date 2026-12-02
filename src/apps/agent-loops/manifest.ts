import { defineApp } from "@/registry/types";

export default defineApp({
  id: "agent-loops",
  name: "How my agents ship code",
  description:
    "A case study: daily agent runs that propose, build, test, deploy and roll back changes after Ve approves them.",
  icon: "↻",
  tint: "slate",
  kind: "internal",
  visibility: "public",
});
