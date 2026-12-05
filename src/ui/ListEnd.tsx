import { useSyncExternalStore } from "react";
import { listEnd, subscribeListEnd, type ListEndProps } from "./listEndStore";

/** Renders the list's last row (listEndStore.ts), or nothing. Put it inside a <ul className="ui-list">. */
export function ListEnd(props: ListEndProps) {
  const Row = useSyncExternalStore(subscribeListEnd, listEnd, listEnd);
  return Row ? <Row {...props} /> : null;
}
