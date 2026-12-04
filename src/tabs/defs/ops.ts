import { defineTab } from "../types";

// The ops hub dashboard, mounted live from the hub's own build on this origin
// (src/shell/ops/, docs/ops-hub-contract.md).
export default defineTab({
  id: "ops",
  label: "Ops",
  icon: "pulse",
  kind: "panel",
  load: () => import("@/shell/ops/OpsPanel"),
  // The chip badge without opening the tab: fetchCount every 5 min while visible.
  background: () => import("@/shell/ops/background"),
  // The element lays itself out on its own width (container queries), up to
  // a stream plus a right rail: give it the full-width column on desktop.
  fullWidth: true,
  // #/tab/ops/<view> (docs/ops-hub-contract.md: `view`, ops-hub:navigate).
  subroutes: true,
  order: 25,
  visibility: "private",
});
