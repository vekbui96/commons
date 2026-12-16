import type { ReactNode } from "react";
import { Button } from "@/ui";
import { errorText, type Banner } from "./model";
import type { Load } from "./useLoad";

export function Notice({ banner, children }: { banner: Banner; children?: ReactNode }) {
  return (
    <div className={`ui-notice ui-notice--${banner.tone}`} role={banner.tone === "info" ? "status" : "alert"}>
      <p className="ui-notice__title">{banner.title}</p>
      <p className="ui-notice__text">{banner.text}</p>
      {children}
    </div>
  );
}

/** A section title with an optional Refresh button. */
export function SectionHead({ id, title, onRefresh }: { id: string; title: string; onRefresh?: () => void }) {
  return (
    <div className="nx-head">
      <h2 className="nx-title" id={id}>
        {title}
      </h2>
      {onRefresh && (
        <Button variant="secondary" onClick={onRefresh}>
          Refresh
        </Button>
      )}
    </div>
  );
}

/** Loading line, a visible error with Try again, or the content. */
export function Loaded<T>({
  load,
  what,
  retry,
  children,
}: {
  load: Load<T>;
  what: string;
  retry: () => void;
  children: (data: T) => ReactNode;
}) {
  if (load.state === "loading")
    return (
      <p className="nx-muted" role="status">
        Loading {what}…
      </p>
    );
  if (load.state === "error")
    return (
      <Notice banner={{ tone: "warn", title: `Couldn't load ${what}`, text: errorText(load.error) }}>
        <Button variant="secondary" onClick={retry}>
          Try again
        </Button>
      </Notice>
    );
  return <>{children(load.data)}</>;
}

/** An inline error line under a row or form (role=alert so it is announced). */
export function ErrorLine({ error }: { error: unknown }) {
  if (error === null || error === undefined) return null;
  return (
    <p className="nx-error" role="alert">
      {errorText(error)}
    </p>
  );
}

export function Badge({
  tone,
  children,
}: {
  tone: "ok" | "warn" | "danger" | "neutral";
  children: ReactNode;
}) {
  return <span className={`ui-badge ui-badge--sm ui-badge--${tone}`}>{children}</span>;
}
