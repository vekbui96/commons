import { Link } from "react-router";
import { cx, HeaderAction } from "@/ui";
import { ProfileAvatar } from "../SiteAvatar";
import { searchIcon } from "./icons";

export interface HandActionsProps {
  /** How many cards there are ("All 18"); omitted on the All page itself. */
  total?: number;
  onFind: () => void;
}

/** Find and All. On a phone they are the bottom bar, in the thumb's reach; on a desktop, in the header. */
function HandActions({ total, onFind }: HandActionsProps) {
  return (
    <>
      <button type="button" className="ui-button ui-button--primary" aria-haspopup="dialog" onClick={onFind}>
        {searchIcon} Find
      </button>
      {total !== undefined && (
        <Link to="/all" className="ui-button ui-button--secondary">
          All {total}
        </Link>
      )}
    </>
  );
}

export interface HandHeaderProps extends HandActionsProps {
  /** On the homepage the wordmark is the h1; elsewhere it leads back to the hand. */
  home?: boolean;
}

export function HandHeader({ home = false, ...actions }: HandHeaderProps) {
  return (
    <header className={cx("hand-header", !home && "hand-header--back")}>
      {home ? (
        <h1 className="ui-poster hand-header__name">Commons</h1>
      ) : (
        <Link to="/" className="ui-poster hand-header__name">
          <span aria-hidden="true">←</span> Commons
        </Link>
      )}
      <div className="hand-header__end">
        <ProfileAvatar />
        <HeaderAction />
        <div className="hand-actions hand-actions--top">
          <HandActions {...actions} />
        </div>
      </div>
    </header>
  );
}

/** The phone's bottom bar. */
export function HandBar(actions: HandActionsProps) {
  return (
    <div className="hand-actions hand-actions--bar">
      <HandActions {...actions} />
    </div>
  );
}
