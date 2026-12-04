import { setFeedbackActive, useFeedbackActive } from "./store";
import { feedbackIcon } from "./tools";

/**
 * "Live feedback", next to the "Private" badge (src/ui/HeaderAction.tsx).
 * Turns feedback mode on and off; pressed while it is on.
 */
export function FeedbackButton() {
  const active = useFeedbackActive();
  return (
    <button
      type="button"
      className="fb-trigger"
      data-feedback-trigger=""
      aria-pressed={active}
      title={active ? "Leave feedback mode (your draft stays)" : "Notes and screenshots about this page"}
      onClick={() => setFeedbackActive(!active)}
    >
      {feedbackIcon}
      <span className="fb-trigger__text">Live feedback</span>
    </button>
  );
}
