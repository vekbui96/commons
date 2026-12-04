import type { ReactNode } from "react";
import { cx } from "./cx";
import { useScrolled } from "./useScrolled";

export interface SiteHeaderProps {
  /** The pill at the start of the top row. */
  start: ReactNode;
  /** The badge and the header action at the end of the top row. */
  end?: ReactNode;
  /** The second row (an app's title). */
  children?: ReactNode;
  /** Extra classes on the <header> element. */
  className?: string;
}

/**
 * The sticky header in the homepage's design: a pill on the left, the badge
 * and header action on the right, an optional second row, and a hairline edge
 * once the page scrolls. From 48rem up it follows the full-width column.
 */
export function SiteHeader({ start, end, children, className }: SiteHeaderProps) {
  const scrolled = useScrolled();
  return (
    <header className={cx("ui-header", className)} data-scrolled={scrolled || undefined}>
      <div className="ui-header__inner">
        <div className="ui-header__bar">
          {start}
          {end && <div className="ui-header__end">{end}</div>}
        </div>
        {children}
      </div>
    </header>
  );
}
