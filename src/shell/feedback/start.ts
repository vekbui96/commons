import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { setHeaderAction, setListEnd } from "@/ui";
import { FeedbackButton } from "./FeedbackButton";
import { FeedbackRoot } from "./FeedbackRoot";
import { ProposeRow } from "./proposal/ProposeRow";

/** True inside a frame (the Mobile tool's phone frame shows this same site). */
function inFrame(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

let started = false;

/**
 * Private build only (main.tsx): puts "Live feedback" in the header and gives
 * the toolbar its own React root at the end of <body>, outside the page, so a
 * capture can leave it out. Nothing inside the Mobile tool's frame.
 */
export function startFeedback(): void {
  if (started || inFrame()) return;
  started = true;
  const host = document.createElement("div");
  host.className = "fb-host";
  document.body.append(host);
  createRoot(host).render(createElement(FeedbackRoot, { host }));
  setHeaderAction(FeedbackButton);
  // "Propose an app": the dashed last row of the Private and Public tabs.
  setListEnd(ProposeRow);
}
