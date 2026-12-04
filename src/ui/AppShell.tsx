import { useEffect, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { cx } from "./cx";
import { HeaderAction } from "./HeaderAction";
import { SiteHeader } from "./SiteHeader";
import { SiteMark } from "./SiteMark";

export interface AppShellProps {
  /** The app name, shown in the header's second row as the page's h1. */
  title: string;
  /** One line under the top bar. */
  description?: ReactNode;
  /** ~1100px content column instead of ~680px. */
  wide?: boolean;
  /** Where "← Commons" and Esc go: the homepage tab the user came from (default "/"). */
  backTo?: string;
  children: ReactNode;
}

const EDITABLE = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

/**
 * The frame every internal app sits in: the shared header (SiteHeader, the
 * homepage's design) with a "← Commons" pill, the badge and the header action,
 * the app name below them, then one content column. Esc goes back to Commons (inside a text field
 * it first leaves the field).
 */
export function AppShell({ title, description, wide = false, backTo = "/", children }: AppShellProps) {
  const navigate = useNavigate();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest(EDITABLE)) {
        target.blur();
        return;
      }
      navigate(backTo);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate, backTo]);

  return (
    <div className="ui-shell">
      {/* ui-topbar: kept as a hook for header-action styles that target app pages. */}
      <SiteHeader
        className="ui-topbar"
        start={
          <Link to={backTo} className="ui-header__pill">
            <span aria-hidden="true">←</span> Commons
          </Link>
        }
        end={
          <>
            <SiteMark />
            <HeaderAction />
          </>
        }
      >
        <h1 className="ui-header__title">{title}</h1>
      </SiteHeader>
      <main className={cx("ui-column", wide && "is-wide")}>
        {description && <p className="ui-shell__lede">{description}</p>}
        {children}
      </main>
    </div>
  );
}
