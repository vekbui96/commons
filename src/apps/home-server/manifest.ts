import { defineApp } from "@/registry/types";

export default defineApp({
  id: "home-server",
  name: "Server map",
  description: "A simple map of Ve's home server: what runs where, and who can reach it.",
  icon: "⌂",
  tint: "steel",
  kind: "internal",
  visibility: "public",
  wide: true,
});
