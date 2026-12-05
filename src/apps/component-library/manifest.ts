import { defineApp } from "@/registry/types";

// The private component library (Storybook), served next to the private Commons
// at /components/ by scripts/deploy-private.ps1. Private only: never on Pages.
export default defineApp({
  id: "component-library",
  name: "Components",
  description: "Every reusable component across my sites, with a feedback button",
  icon: "◫",
  tint: "steel",
  kind: "external",
  url: "/components/",
  visibility: "private",
});
