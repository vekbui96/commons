import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CardLink } from "../cards/CardLink";
import { CardRowBody } from "./CardRowBody";
import { findCards, type Card } from "./catalog";

export interface FindDialogProps {
  cards: readonly Card[];
  onClose: () => void;
}

/** Find an app by name or by what it does. Enter opens the first match; the arrows move through them. */
export function FindDialog({ cards, onClose }: FindDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const titleId = useId();
  const [query, setQuery] = useState("");
  const matches = findCards(cards, query);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    inputRef.current?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent) {
    const links = [...(listRef.current?.querySelectorAll("a") ?? [])];
    const at = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      links[Math.min(at + 1, links.length - 1)]?.focus();
    } else if (event.key === "ArrowUp" && at >= 0) {
      event.preventDefault();
      if (at === 0) inputRef.current?.focus();
      else links[at - 1]?.focus();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="ui-dialog find"
      data-theme="playing-card"
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDown={onKeyDown}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog element itself.
        if (event.target === event.currentTarget) dialogRef.current?.close();
      }}
    >
      <div className="find__body">
        <div className="find__top">
          <h2 className="ui-poster ui-poster--sm" id={titleId}>
            Find
          </h2>
          <button
            type="button"
            className="ui-button ui-button--ghost"
            onClick={() => dialogRef.current?.close()}
          >
            Close
          </button>
        </div>
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            if (query.trim()) listRef.current?.querySelector("a")?.click();
          }}
        >
          <input
            ref={inputRef}
            className="ui-input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Find an app"
            placeholder="A name, or what it does"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="go"
          />
        </form>
        <p className="visually-hidden" role="status">
          {matches.length === 1 ? "1 app" : `${matches.length} apps`}
        </p>
        {matches.length > 0 ? (
          <ul className="find__list" ref={listRef}>
            {matches.map((card) => (
              <li key={card.key}>
                <CardLink card={card} className="card-row__link" onClick={() => dialogRef.current?.close()}>
                  <CardRowBody card={card} />
                </CardLink>
              </li>
            ))}
          </ul>
        ) : (
          <p className="find__none">No app matches “{query.trim()}”.</p>
        )}
      </div>
    </dialog>
  );
}
