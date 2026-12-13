import type { Ref } from "react";
import { cx } from "@/ui";
import { legendChampion } from "./cards";
import type { Card, GameNumber, TurnOrder } from "./model";

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="ui-segmented ui-segmented--lg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          className="ui-segmented__option"
          aria-pressed={value === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * The matchup bar: who you face (tap to change), Full or Quick, turn order and game.
 * Sticky under the site header once a legend is picked, so the toggles stay one tap away.
 */
export function MatchupBar({
  barRef,
  legend,
  sticky,
  picking,
  panelId,
  onTogglePicker,
  quick,
  onQuick,
  order,
  onOrder,
  game,
  onGame,
  deckLabel,
  onDeck,
  sections,
  current,
  onJump,
}: {
  barRef: Ref<HTMLDivElement>;
  legend: Card | null;
  sticky: boolean;
  picking: boolean;
  panelId: string;
  onTogglePicker: () => void;
  quick: boolean;
  onQuick: (q: boolean) => void;
  order: TurnOrder;
  onOrder: (o: TurnOrder) => void;
  game: GameNumber;
  onGame: (g: GameNumber) => void;
  /** Shown in the desktop rail only (the select itself lives in the deck section). */
  deckLabel: string;
  onDeck: () => void;
  /** Jump links to the page's sections (empty before a pick). */
  sections: { id: string; label: string }[];
  current: string | null;
  onJump: (id: string) => void;
}) {
  const champ = legend ? legendChampion(legend) : "";
  const rest = legend ? legend.name.slice(champ.length) : "";
  return (
    <div className={cx("rb-bar", sticky && "is-sticky")} ref={barRef}>
      <div className="rb-bar__row">
        {legend ? (
          <button
            type="button"
            className="rb-opp"
            aria-expanded={picking}
            aria-controls={panelId}
            title={legend.name}
            onClick={onTogglePicker}
          >
            <span className="rb-opp__art" aria-hidden="true">
              {legend.image && (
                <img src={legend.image} alt="" width={40} height={40} decoding="async" fetchPriority="high" />
              )}
            </span>
            <span className="rb-opp__text">
              <span className="rb-opp__name">
                vs {champ}
                <span className="rb-sr">{rest}</span>
              </span>
              <span className="rb-opp__action">{picking ? "Close" : "Change"}</span>
            </span>
          </button>
        ) : (
          <p className="rb-opp">
            <strong>Choose their legend</strong>
          </p>
        )}
        <Segmented<"full" | "quick">
          label="View"
          value={quick ? "quick" : "full"}
          disabled={!legend}
          options={[
            { value: "full", label: "Full" },
            { value: "quick", label: "Quick" },
          ]}
          onChange={(v) => onQuick(v === "quick")}
        />
      </div>
      <div className="rb-bar__row rb-bar__row--start">
        <Segmented<TurnOrder>
          label="Turn order"
          value={order}
          options={[
            { value: "first", label: "1st" },
            { value: "second", label: "2nd" },
          ]}
          onChange={onOrder}
        />
        <Segmented<GameNumber>
          label="Game"
          value={game}
          options={[
            { value: 1, label: "G1" },
            { value: 2, label: "G2" },
            { value: 3, label: "G3" },
          ]}
          onChange={onGame}
        />
      </div>
      {legend && !quick && (
        <p className="rb-bar__deck rb-muted">
          My deck: {deckLabel}.{" "}
          <button type="button" className="rb-linkbtn" onClick={onDeck}>
            Change
          </button>
        </p>
      )}
      {sections.length > 0 && (
        <nav className="rb-jump" aria-label="Sections">
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              className={cx("ui-chip", current === s.id && "is-selected")}
              aria-current={current === s.id ? "location" : undefined}
              onClick={() => onJump(s.id)}
            >
              {s.label}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
