import type { ReactNode } from "react";

/**
 * The toolbar's tools, in order. A `mode` tool is one of a set (exactly one is
 * on: what a click on the page does); a `toggle` changes how the page is shown
 * and works with any mode. Adding a tool = one entry here plus its handling in
 * FeedbackRoot.
 */
export type ToolKind = "mode" | "toggle";

export interface ToolDef {
  id: string;
  label: string;
  /** One line, for the tooltip and screen readers. */
  hint: string;
  kind: ToolKind;
  icon: ReactNode;
}

const svg = (children: ReactNode) => (
  <svg
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
);

export const TOOLS: readonly ToolDef[] = [
  {
    id: "mouse",
    label: "Mouse",
    hint: "Use the page as normal",
    kind: "mode",
    icon: svg(<path d="M5 3l14 7.5-6.2 1.7L10 19 5 3z" />),
  },
  {
    id: "screenshot",
    label: "Screenshot",
    hint: "Drag a box over the page to capture it",
    kind: "mode",
    icon: svg(
      <>
        <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" />
        <circle cx="12" cy="12" r="3" />
      </>,
    ),
  },
  {
    id: "mobile",
    label: "Mobile",
    hint: "Show this page at phone width (390px)",
    kind: "toggle",
    icon: svg(
      <>
        <rect x="7" y="3" width="10" height="18" rx="2" />
        <path d="M11 18h2" />
      </>,
    ),
  },
];

export const DEFAULT_MODE = "mouse";

/** The feedback mark on the header button. */
export const feedbackIcon = svg(
  <>
    <path d="M4 5h16v11H9l-5 4V5z" />
    <path d="M8 9h8M8 12h5" />
  </>,
);

export const closeIcon = svg(<path d="M6 6l12 12M18 6L6 18" />);
