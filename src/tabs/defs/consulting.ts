import { defineTab } from "../types";

// The consulting desk, mounted live from its own private build on this origin
// (src/shell/consulting/, docs/consulting-desk-contract.md).
export default defineTab({
  id: "consulting",
  label: "Consulting",
  icon: "briefcase",
  kind: "panel",
  load: () => import("@/shell/consulting/ConsultingPanel"),
  // The chip badge without opening the tab: fetchCount every 5 min while visible.
  background: () => import("@/shell/consulting/background"),
  // A board from a wide desk: give it the full-width column on desktop.
  fullWidth: true,
  // #/tab/consulting/<clientId> = that client's workspace.
  subroutes: true,
  order: 27,
  visibility: "private",
});
