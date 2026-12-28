import { useEffect, type ReactNode } from "react";
import { useNavigationType } from "react-router";
import { cx, useEscapeTo, type AppShellProps } from "@/ui";
import { CardArt } from "../cards/art";
import { TableLines } from "../cards/TableLines";
import "../cards/cards.css";
import { FrameBar } from "./FrameBar";
import { useDark } from "./useDark";

export interface AppFrameProps extends AppShellProps {
  /** The app's id: its card's art lies beside the title. */
  appId?: string;
  /** At the end of the bar, across from the way back. */
  barEnd?: ReactNode;
}

/**
 * The frame of every public app: the homepage's blue table with the app's name and the card it was opened
 * from, then a calm sheet to read or work on. The sheet is card stock in light. That theme is light in
 * both modes, so in dark the sheet takes the table's own dark colours.
 */
export function AppFrame({
  appId,
  barEnd,
  title,
  description,
  wide = false,
  backTo = "/",
  children,
}: AppFrameProps) {
  useEscapeTo(backTo);
  const dark = useDark();
  const arrivedByBack = useNavigationType() === "POP";

  // Opened from the homepage scrolled down: start at the title. Back and reload keep their place.
  useEffect(() => {
    if (!arrivedByBack) window.scrollTo(0, 0);
  }, [appId, arrivedByBack]);

  return (
    <div className={cx("hand-page", "frame", wide && "is-wide")} data-theme="table">
      <FrameBar backTo={backTo} end={barEnd} />
      <div className="frame-head">
        <TableLines />
        <div className="frame-head__inner">
          <h1 className="ui-poster frame-head__title">{title}</h1>
          {description && <p className="frame-head__lede">{description}</p>}
          {appId && (
            <div className="frame-head__card">
              <div className="ui-playcard" data-theme="playing-card" aria-hidden="true">
                <CardArt id={appId} name={title} className="ui-playcard__art" />
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="frame-sheet" data-theme={dark ? "table" : "playing-card"}>
        <main className={cx("ui-column", wide && "is-wide")}>{children}</main>
      </div>
    </div>
  );
}
