import { useId, useState, type ReactNode } from "react";
import { Toast, useToast } from "@/ui";
import { findCard } from "./cards";
import { CardThumb, Costs, Prov } from "./bits";
import { domainEdge } from "./helpers";
import { BAN_LIST, FORMAT } from "./content/format";
import {
  applyAlternative,
  applySwaps,
  bump,
  exportList,
  total,
  validate,
  type Check,
  type Counts,
  swapLine,
  type Swaps,
} from "./deck";
import type { DeckVersion, GameNumber, SideboardPlan, TurnOrder } from "./model";
import { G1_NOTE } from "./parts";

const ORDER_TEXT: Record<TurnOrder, string> = { first: "going first", second: "going second" };

function SwapRows({ counts, sign, label }: { counts: Counts; sign: "+" | "−"; label: string }) {
  const rows = [...counts].filter(([, n]) => n > 0);
  return (
    <div>
      <h3 className="rb-h3">
        {label} <span className="num rb-muted">({total(counts)})</span>
      </h3>
      {rows.length ? (
        <ul className="rb-list" aria-label={label}>
          {rows.map(([card, n]) => {
            const c = findCard(card);
            return (
              <li key={card} className={`rb-swaprow ${domainEdge(c?.domains ?? [])}`}>
                {c ? <CardThumb card={c} /> : <span className="rb-thumb rb-thumb--sm" aria-hidden="true" />}
                <span className="num rb-swaprow__n">
                  {sign}
                  {n}
                </span>
                <span>{card}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rb-muted">None.</p>
      )}
    </div>
  );
}

const BADGE = { ok: "ui-badge--ok", error: "ui-badge--danger", warning: "ui-badge--warn" } as const;
const BADGE_TEXT = { ok: "OK", error: "Fix", warning: "Check" } as const;

function CheckItem({ c }: { c: Check }) {
  return (
    <li className="rb-check">
      <span className={`ui-badge ui-badge--sm ${BADGE[c.severity]}`}>{BADGE_TEXT[c.severity]}</span>
      <span>
        <strong>{c.label}.</strong> {c.detail}
      </span>
    </li>
  );
}

/** One line for the checks; only the ones to look at are listed, the rest sit in a disclosure. */
function ChecksSummary({ checks }: { checks: Check[] }) {
  const notOk = checks.filter((c) => c.severity !== "ok");
  return (
    <div className="rb-checksum">
      <p>
        {notOk.length === 0
          ? `All ${checks.length} checks pass.`
          : `${checks.length - notOk.length} of ${checks.length} pass, ${notOk.length} to check:`}
      </p>
      {notOk.length > 0 && (
        <ul className="rb-checks" aria-label="Checks to look at">
          {notOk.map((c) => (
            <CheckItem key={c.id} c={c} />
          ))}
        </ul>
      )}
      <details className="ui-disclosure">
        <summary className="ui-disclosure__summary">All checks</summary>
        <div className="ui-disclosure__body">
          <ul className="rb-checks" aria-label="Deck checks">
            {checks.map((c) => (
              <CheckItem key={c.id} c={c} />
            ))}
          </ul>
        </div>
      </details>
    </div>
  );
}

/**
 * The read-only swaps for this game and turn order: Bring in / Take out, the checks in
 * one line, and Copy. Used by the full planner and by quick reference.
 */
export function SwapSummary({
  deck,
  plan,
  swaps,
  edited,
  game,
  order,
  actions,
}: {
  deck: DeckVersion;
  plan: SideboardPlan | undefined;
  swaps: Swaps;
  edited: boolean;
  game: GameNumber;
  order: TurnOrder;
  actions?: ReactNode;
}) {
  const { show, toast } = useToast();
  const checks = validate(deck, swaps, FORMAT, BAN_LIST);
  const bad = checks.some((c) => c.severity === "error");
  const result = applySwaps(deck, swaps);

  async function copy() {
    try {
      await navigator.clipboard.writeText(exportList(deck, result));
      show("Deck list copied.", "ok");
    } catch {
      show('Couldn\'t copy here. Open "Deck list as text" and select it instead.', "warn");
    }
  }

  return (
    <div className="rb-swapsum">
      <div className="rb-swapsum__head">
        <p>
          <strong>{plan ? plan.label : "No sideboard plan for this matchup yet."}</strong>
          {edited && " (edited by you)"}
        </p>
        <p className="rb-muted">
          Game {game}, {ORDER_TEXT[order]}.{!plan && " Edit the swaps yourself; the checks keep it legal."}
        </p>
        {plan && <Prov p={plan.provenance} />}
      </div>
      {total(swaps.ins) + total(swaps.outs) > 0 && (
        <div className="rb-sb__cols rb-sb__cols--fixed">
          <SwapRows counts={swaps.ins} sign="+" label="Bring in" />
          <SwapRows counts={swaps.outs} sign="−" label="Take out" />
        </div>
      )}
      <ChecksSummary checks={checks} />
      <div className="rb-actions">
        <button type="button" className="ui-button ui-button--primary" onClick={copy} disabled={bad}>
          Copy deck list
        </button>
        {actions}
      </div>
      {bad && <p className="rb-muted">Fix the checks above to copy a legal list.</p>}
      <Toast {...toast} />
    </div>
  );
}

function Stepper({
  card,
  value,
  max,
  onChange,
  verb,
}: {
  card: string;
  value: number;
  max: number;
  onChange: (delta: number) => void;
  verb: "out" | "in";
}) {
  const c = findCard(card);
  return (
    <li className={value ? "rb-step is-changed" : "rb-step"}>
      {c && <CardThumb card={c} />}
      <span className="rb-row__main">
        <span className="rb-row__title">{card}</span>
        <span className="rb-row__sub">
          {c && <Costs card={c} />} <span className="num">{max}</span> in{" "}
          {verb === "out" ? "deck" : "sideboard"}
        </span>
      </span>
      <span
        className="rb-step__ctl"
        role="group"
        aria-label={`${card}, ${verb === "in" ? "bring in" : "take out"}`}
      >
        <button
          type="button"
          className="ui-button ui-button--secondary"
          aria-label={`One fewer ${card} ${verb}`}
          disabled={value <= 0}
          onClick={() => onChange(-1)}
        >
          −
        </button>
        <span className={value ? "num rb-step__n" : "num rb-step__n rb-muted"}>
          {value ? `${verb === "out" ? "−" : "+"}${value}` : "0"}
        </span>
        <button
          type="button"
          className="ui-button ui-button--secondary"
          aria-label={`One more ${card} ${verb}`}
          disabled={value >= max}
          onClick={() => onChange(1)}
        >
          +
        </button>
      </span>
    </li>
  );
}

/** The steppers. Only the cards with a count (or touched while editing) show until "Show all". */
function SwapEditor({
  id,
  deck,
  swaps,
  edited,
  onSwaps,
  onReset,
}: {
  id: string;
  deck: DeckVersion;
  swaps: Swaps;
  edited: boolean;
  onSwaps: (s: Swaps) => void;
  onReset: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  // Every main-deck and sideboard card, plus any swap card this version lacks.
  const extraIns = [...swaps.ins.keys()].filter((c) => !deck.sideboard.some((e) => e.card === c));
  const extraOuts = [...swaps.outs.keys()].filter((c) => !deck.main.some((e) => e.card === c));
  const ins = [
    ...deck.sideboard.map((e) => [e.card, e.qty] as const),
    ...extraIns.map((c) => [c, 0] as const),
  ];
  const outs = [...deck.main.map((e) => [e.card, e.qty] as const), ...extraOuts.map((c) => [c, 0] as const)];
  const all = ins.length + outs.length;

  const column = (side: "ins" | "outs", rows: (readonly [string, number])[], label: string) => {
    const counts = swaps[side];
    const shown = rows.filter(
      ([card]) => showAll || (counts.get(card) ?? 0) > 0 || touched.has(`${side}:${card}`),
    );
    return (
      <div>
        <h3 className="rb-h3">{label}</h3>
        <ul className="rb-list">
          {shown.map(([card, max]) => (
            <Stepper
              key={card}
              card={card}
              verb={side === "ins" ? "in" : "out"}
              value={counts.get(card) ?? 0}
              max={Math.max(max, counts.get(card) ?? 0)}
              onChange={(d) => {
                setTouched((t) => new Set(t).add(`${side}:${card}`));
                onSwaps(bump(swaps, side, card, d));
              }}
            />
          ))}
        </ul>
      </div>
    );
  };

  return (
    <div className="rb-editor" id={id}>
      <div className="rb-editor__head">
        <p className="num" aria-live="polite">
          {total(swaps.ins)} in, {total(swaps.outs)} out
        </p>
        <button type="button" className="ui-button ui-button--secondary" onClick={onReset} disabled={!edited}>
          Reset to the plan
        </button>
      </div>
      <div className="rb-sb__cols">
        {column("ins", ins, "Bring in")}
        {column("outs", outs, "Take out")}
      </div>
      {!showAll && (
        <button
          type="button"
          className="ui-button ui-button--secondary rb-start"
          onClick={() => setShowAll(true)}
        >
          Show all {all} cards
        </button>
      )}
    </div>
  );
}

/** Game 1 plays the main deck: one line previews the game 2 swaps. */
export function G1Preview({
  plan,
  swaps,
  onGame,
}: {
  plan: SideboardPlan | undefined;
  swaps: Swaps;
  onGame: (g: GameNumber) => void;
}) {
  const line = swapLine(swaps);
  return (
    <div className="rb-sb">
      <p className="rb-muted">{G1_NOTE}</p>
      <p className="rb-preview">
        <strong>Game 2 swaps:</strong> {line || (plan ? "no changes." : "no plan for this matchup yet.")}
      </p>
      {plan && <Prov p={plan.provenance} />}
      <button type="button" className="ui-button ui-button--secondary rb-start" onClick={() => onGame(2)}>
        Open game 2 swaps
      </button>
    </div>
  );
}

export function SideboardPlanner({
  deck,
  plans,
  plan,
  swaps,
  game,
  order,
  edited,
  onPlan,
  onSwaps,
  onReset,
  onGame,
  original,
}: {
  deck: DeckVersion;
  plans: SideboardPlan[];
  plan: SideboardPlan | undefined;
  swaps: Swaps;
  game: GameNumber;
  order: TurnOrder;
  edited: boolean;
  onPlan: (id: string) => void;
  onSwaps: (s: Swaps) => void;
  onReset: () => void;
  onGame: (g: GameNumber) => void;
  original?: SideboardPlan;
}) {
  const [editing, setEditing] = useState(false);
  const editorId = useId();
  const result = applySwaps(deck, swaps);

  if (game === 1) return <G1Preview plan={plan} swaps={swaps} onGame={onGame} />;

  const reasons = plan ? [...plan.ins, ...plan.outs].filter((x) => x.reason) : [];

  return (
    <div className="rb-sb">
      {plans.length > 1 && (
        <div className="ui-segmented ui-segmented--lg rb-wrap" role="group" aria-label="Sideboard plan">
          {plans.map((p) => (
            <button
              key={p.id}
              type="button"
              className="ui-segmented__option"
              aria-pressed={plan?.id === p.id}
              onClick={() => onPlan(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      <SwapSummary
        deck={deck}
        plan={plan}
        swaps={swaps}
        edited={edited}
        game={game}
        order={order}
        actions={
          <button
            type="button"
            className="ui-button ui-button--secondary"
            aria-expanded={editing}
            aria-controls={editorId}
            onClick={() => setEditing(!editing)}
          >
            {editing ? "Done editing" : "Edit swaps"}
          </button>
        }
      />

      {editing && (
        <SwapEditor
          id={editorId}
          deck={deck}
          swaps={swaps}
          edited={edited}
          onSwaps={onSwaps}
          onReset={onReset}
        />
      )}

      <div className="rb-more">
        {plan && (reasons.length > 0 || plan.notes.length > 0) && (
          <details className="ui-disclosure">
            <summary className="ui-disclosure__summary">Why these swaps</summary>
            <div className="ui-disclosure__body">
              {reasons.length > 0 && (
                <ul className="rb-swaps">
                  {reasons.map((x) => (
                    <li key={`${x.card}-${x.reason}`}>
                      <strong>{x.card}:</strong> {x.reason}
                    </li>
                  ))}
                </ul>
              )}
              {plan.notes.map((n) => (
                <p key={n} className="rb-muted">
                  {n}
                </p>
              ))}
            </div>
          </details>
        )}
        {original && (
          <details className="ui-disclosure">
            <summary className="ui-disclosure__summary">Greg's original plan (pre-ban list)</summary>
            <div className="ui-disclosure__body">
              <ul className="rb-swaps">
                {original.ins.map((x) => (
                  <li key={`oi-${x.card}`}>
                    <span className="num">+{x.qty}</span> {x.card}
                  </li>
                ))}
                {original.outs.map((x) => (
                  <li key={`oo-${x.card}`}>
                    <span className="num">−{x.qty}</span> {x.card}
                  </li>
                ))}
              </ul>
              {original.notes.map((n) => (
                <p key={n} className="rb-muted">
                  {n}
                </p>
              ))}
              <Prov p={original.provenance} />
            </div>
          </details>
        )}
        {plan && plan.alternatives.length > 0 && (
          <details className="ui-disclosure">
            <summary className="ui-disclosure__summary">Alternatives ({plan.alternatives.length})</summary>
            <div className="ui-disclosure__body">
              <ul className="rb-alts">
                {plan.alternatives.map((alt) => (
                  <li key={alt.text}>
                    <p>{alt.text}</p>
                    <button
                      type="button"
                      className="ui-button ui-button--secondary rb-start"
                      aria-label={`Apply: ${alt.text}`}
                      onClick={() => onSwaps(applyAlternative(swaps, alt))}
                    >
                      Apply
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        )}
        <details className="ui-disclosure">
          <summary className="ui-disclosure__summary">Deck list as text</summary>
          <div className="ui-disclosure__body">
            <pre className="rb-pre">{exportList(deck, result)}</pre>
          </div>
        </details>
      </div>
    </div>
  );
}
