import { defineApp } from "@/registry/types";

export default defineApp({
  id: "changelog",
  name: "Changelog",
  description: "What Ve has shipped lately, newest first: the problem and the fix, one line each.",
  icon: "≡",
  tint: "stone",
  kind: "internal",
  visibility: "public",
  wide: true,
});
