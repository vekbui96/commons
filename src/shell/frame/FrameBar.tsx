import type { ReactNode } from "react";
import { Link } from "react-router";
import { SiteHeader } from "@/ui";
import "../cards/designSystem";
import "./frame.css";

export interface FrameBarProps {
  backTo: string;
  /** At the other end of the bar. */
  end?: ReactNode;
}

/** The bar at the top of every public page but the homepage: the way back, on the table's blue. */
export function FrameBar({ backTo, end }: FrameBarProps) {
  return (
    <div className="frame-bar" data-theme="table">
      <SiteHeader
        className="ui-topbar"
        start={
          <Link to={backTo} className="ui-header__pill">
            <span aria-hidden="true">←</span> Commons
          </Link>
        }
        end={end}
      />
    </div>
  );
}
