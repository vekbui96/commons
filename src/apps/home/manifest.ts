import { defineApp } from "@/registry/types";

export default defineApp({
  id: "home",
  name: "Home",
  description:
    "Lights, plugs, the thermostat, speakers and camera stills, room by room, through Home Assistant.",
  icon: "⌂",
  tint: "steel",
  kind: "internal",
  visibility: "private",
});
