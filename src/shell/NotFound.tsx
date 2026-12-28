import type { ReactNode } from "react";
import { Link } from "react-router";
import { PageFrame } from "./frame/PageFrame";

export interface NotFoundProps {
  /** Replaces "There is no app at this address." (e.g. an app outside the visitor's profile). */
  hint?: ReactNode;
  /** At the end of the bar: the badge that switches the view, when that is the hint. */
  barEnd?: ReactNode;
}

export function NotFound({ hint, barEnd }: NotFoundProps) {
  return (
    <PageFrame title="Not here" barEnd={barEnd}>
      <p>{hint ?? "There is no app at this address."}</p>
      <p>
        <Link to="/">Back to Commons</Link>
      </p>
    </PageFrame>
  );
}
