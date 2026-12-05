import type { ListEndProps } from "@/ui";
import { setFeedbackActive } from "../store";
import { openProposal } from "./store";

/**
 * The dashed last row of an apps tab (src/ui/ListEnd.tsx): "Propose a private
 * app" on the Private tab, "Propose a public app" on the Public tab. Opens the
 * proposal form for that visibility.
 */
export function ProposeRow({ visibility }: ListEndProps) {
  const title = visibility === "private" ? "Propose a private app" : "Propose a public app";
  const description =
    visibility === "private"
      ? "Describe it; Claude writes a plan for you to approve."
      : "Built here first; going public needs its own approval.";
  return (
    <li className="ui-listrow pp-row">
      <button
        type="button"
        className="ui-listrow__link pp-row__button"
        aria-haspopup="dialog"
        onClick={(event) => {
          // One thing at a time: the feedback toolbar steps aside (its draft stays).
          setFeedbackActive(false);
          openProposal({ visibility, returnTo: event.currentTarget });
        }}
      >
        <span className="ui-mark pp-row__mark" aria-hidden="true">
          +
        </span>
        <span className="ui-listrow__text">
          <span className="ui-listrow__title">{title}</span>
          <span className="ui-listrow__desc">{description}</span>
        </span>
        <span className="ui-listrow__arrow" aria-hidden="true">
          →
        </span>
      </button>
    </li>
  );
}
