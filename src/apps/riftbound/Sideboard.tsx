import { Toast, useToast } from "@/ui";
import { findCard } from "./cards";
import { CardThumb, Costs, Prov } from "./bits";
import { BAN_LIST, FORMAT } from "./content/format";
import { applyAlternative, applySwaps, bump, exportList, total, validate, type Swaps } from "./deck";
import type { DeckVersion, GameNumber, SideboardPlan } from "./model";
import { G1_NOTE } from "./parts";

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
      <span className="rb-step__ctl">
        <button
          type="button"
          className="ui-button ui-button--secondary"
          aria-label={`One fewer ${card} ${verb}`}
          disabled={value <= 0}
          onClick={() => onChange(-1)}
        >
          −
        </button>
        <span className="num rb-step__n" aria-live="polite" aria-label={`${value} ${card} ${verb}`}>
          {verb === "out" ? "−" : "+"}
          {value}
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

export function SideboardPlanner({
  deck,
  plans,
  plan,
  swaps,
  game,
  edited,
  onPlan,
  onSwaps,
  onReset,
  original,
}: {
  deck: DeckVersion;
  plans: SideboardPlan[];
  plan: SideboardPlan | undefined;
  swaps: Swaps;
  game: GameNumber;
  edited: boolean;
  onPlan: (id: string) => void;
  onSwaps: (s: Swaps) => void;
  onReset: () => void;
  original?: SideboardPlan;
}) {
  const { show, toast } = useToast();
  const checks = validate(deck, swaps, FORMAT, BAN_LIST);
  const bad = checks.filter((c) => c.severity === "error");
  const result = applySwaps(deck, swaps);

  // Rows: every main-deck and sideboard card, plus any swap card this version lacks.
  const extraIns = [...swaps.ins.keys()].filter((c) => !deck.sideboard.some((e) => e.card === c));
  const extraOuts = [...swaps.outs.keys()].filter((c) => !deck.main.some((e) => e.card === c));

  async function copy() {
    const text = exportList(deck, result);
    try {
      await navigator.clipboard.writeText(text);
      show("Deck list copied.", "ok");
    } catch {
      show("Couldn't copy here. Select the list below instead.", "warn");
    }
  }

  return (
    <div className="rb-sb">
      {game === 1 && <p className="ui-notice ui-notice--info rb-notice">{G1_NOTE}</p>}

      {plans.length > 1 && (
        <div className="ui-segmented rb-wrap" role="group" aria-label="Sideboard plan">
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

      {plan ? (
        <div className="rb-note">
          <p>
            <strong>{plan.label}</strong>
            {edited && " (edited by you)"}
          </p>
          {plan.ins.length + plan.outs.length > 0 && (
            <ul className="rb-swaps">
              {plan.ins.map((x) => (
                <li key={`in-${x.card}`}>
                  <span className="num">+{x.qty}</span> {x.card}
                  {x.reason && <span className="rb-muted"> ({x.reason})</span>}
                </li>
              ))}
              {plan.outs.map((x) => (
                <li key={`out-${x.card}`}>
                  <span className="num">−{x.qty}</span> {x.card}
                  {x.reason && <span className="rb-muted"> ({x.reason})</span>}
                </li>
              ))}
            </ul>
          )}
          {plan.notes.map((n) => (
            <p key={n} className="rb-muted">
              {n}
            </p>
          ))}
          <Prov p={plan.provenance} />
          {plan.alternatives.map((alt) => (
            <button
              key={alt.text}
              type="button"
              className="ui-button ui-button--ghost"
              onClick={() => onSwaps(applyAlternative(swaps, alt))}
            >
              Apply: {alt.text}
            </button>
          ))}
        </div>
      ) : (
        <p className="rb-muted">
          No sideboard plan for this matchup yet. Adjust it yourself below; the checks keep it legal.
        </p>
      )}

      {original && (
        <details className="rb-disclosure">
          <summary>Greg's original plan (pre-ban list)</summary>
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
        </details>
      )}

      <div className="rb-sb__cols">
        <div>
          <h3 className="rb-h3">
            Take out <span className="num rb-muted">({total(swaps.outs)})</span>
          </h3>
          <ul className="rb-list">
            {[
              ...deck.main.map((e) => [e.card, e.qty] as const),
              ...extraOuts.map((c) => [c, 0] as const),
            ].map(([card, max]) => (
              <Stepper
                key={card}
                card={card}
                verb="out"
                value={swaps.outs.get(card) ?? 0}
                max={Math.max(max, swaps.outs.get(card) ?? 0)}
                onChange={(d) => onSwaps(bump(swaps, "outs", card, d))}
              />
            ))}
          </ul>
        </div>
        <div>
          <h3 className="rb-h3">
            Bring in <span className="num rb-muted">({total(swaps.ins)})</span>
          </h3>
          <ul className="rb-list">
            {[
              ...deck.sideboard.map((e) => [e.card, e.qty] as const),
              ...extraIns.map((c) => [c, 0] as const),
            ].map(([card, max]) => (
              <Stepper
                key={card}
                card={card}
                verb="in"
                value={swaps.ins.get(card) ?? 0}
                max={Math.max(max, swaps.ins.get(card) ?? 0)}
                onChange={(d) => onSwaps(bump(swaps, "ins", card, d))}
              />
            ))}
          </ul>
        </div>
      </div>

      <h3 className="rb-h3">Checks</h3>
      <ul className="rb-checks" aria-label="Deck checks">
        {checks.map((c) => (
          <li key={c.id} className={`rb-check rb-check--${c.severity}`}>
            <span
              className={`ui-badge ui-badge--sm ${c.severity === "ok" ? "ui-badge--ok" : c.severity === "error" ? "ui-badge--danger" : "ui-badge--warn"}`}
            >
              {c.severity === "ok" ? "OK" : c.severity === "error" ? "Fix" : "Check"}
            </span>
            <span>
              <strong>{c.label}.</strong> {c.detail}
            </span>
          </li>
        ))}
      </ul>

      <div className="rb-actions">
        <button type="button" className="ui-button ui-button--secondary" onClick={onReset}>
          Reset to the plan
        </button>
        <button
          type="button"
          className="ui-button ui-button--primary"
          onClick={copy}
          disabled={bad.length > 0}
        >
          Copy deck list
        </button>
      </div>
      {bad.length > 0 && <p className="rb-muted">Fix the checks above to copy a legal list.</p>}
      <details className="rb-disclosure">
        <summary>Deck list as text</summary>
        <pre className="rb-pre">{exportList(deck, result)}</pre>
      </details>
      <Toast {...toast} />
    </div>
  );
}
