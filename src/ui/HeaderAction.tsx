import { useSyncExternalStore } from "react";
import { headerAction, subscribeHeaderAction } from "./headerActionStore";

/** Renders the header action (headerActionStore.ts), or nothing. */
export function HeaderAction() {
  const Action = useSyncExternalStore(subscribeHeaderAction, headerAction, headerAction);
  return Action ? <Action /> : null;
}
