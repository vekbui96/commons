import { defineApp } from "@/registry/types";

export default defineApp({
  id: "riftbound",
  name: "Riftbound Matchup Companion",
  description:
    "Shen matchup prep for Riftbound: threats, sideboard plans and a 30-second summary, every tip sourced.",
  icon: "R",
  tint: "indigo",
  kind: "internal",
  visibility: "public",
  wide: true,
});
