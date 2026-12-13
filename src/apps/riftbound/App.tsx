import { useEffect, useMemo, useState } from "react";
import { findCard, legendKit, SNAPSHOT, typeLine } from "./cards";
import { Prov, Section, StatusBadge } from "./bits";
import { formatDate } from "./helpers";
import { DECK_VERSIONS, DECKS, SHEN_INTERACTIONS, SHEN_V1, SHEN_V2 } from "./content/decks";
import { BAN_LIST, FORMAT } from "./content/format";
import { STALE_ARCHETYPES } from "./content/matchups";
import { SOURCES } from "./content/sources";
import { planSwaps, type Swaps } from "./deck";
import type { GameNumber, Note, StrategyKey, TurnOrder } from "./model";
import {
  COMPOSITION_NOTE,
  DIFFICULTY_LABEL,
  DIFFICULTY_NOTE,
  DISCLAIMER,
  DISCLAIMER_SHORT,
  INTRO,
  NO_DATA,
  SECTION_TITLES,
  SOURCE_TYPE_LABEL,
  STRATEGY_TITLES,
} from "./parts";
import { LegendPicker } from "./Picker";
import { SideboardPlanner } from "./Sideboard";
import { load, save, type Settings } from "./storage";
import { ThreatLibrary } from "./Threats";
import { matchupFor, plansFor, strategy, summary, threats, type Context } from "./view";
import "./riftbound.css";

const PLAN_KEYS: StrategyKey[] = [
  "playstyle",
  "enemyWin",
  "myWin",
  "early",
  "mid",
  "late",
  "tempo",
  "battlefields",
  "mistakes",
];

function Notes({ notes }: { notes: Note[] }) {
  return (
    <ul className="rb-notes">
      {notes.map((n) => (
        <li key={n.text}>
          <p>{n.text}</p>
          <Prov p={n.provenance} />
        </li>
      ))}
    </ul>
  );
}

function StrategyBlock({ plan, keys }: { plan: Partial<Record<StrategyKey, Note[]>>; keys: StrategyKey[] }) {
  const filled = keys.filter((k) => plan[k]?.length);
  const empty = keys.filter((k) => !plan[k]?.length);
  return (
    <div className="rb-strategy">
      {filled.map((k) => (
        <div key={k}>
          <h3 className="rb-h3">{STRATEGY_TITLES[k]}</h3>
          <Notes notes={plan[k]!} />
        </div>
      ))}
      {empty.length > 0 && (
        <p className="rb-muted">
          {NO_DATA} {empty.map((k) => STRATEGY_TITLES[k]).join(", ")}.
        </p>
      )}
    </div>
  );
}

function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="rb-control">
      <span className="ui-field__label" id={`rb-l-${label}`}>
        {label}
      </span>
      <div className="ui-segmented" role="group" aria-labelledby={`rb-l-${label}`}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            className="ui-segmented__option"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const toPairs = (m: Map<string, number>) => [...m];

export default function RiftboundApp() {
  const [settings, setSettings] = useState<Settings>(() => load(SHEN_V2));
  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));
  useEffect(() => save(settings), [settings]);

  const deck = DECK_VERSIONS.find((d) => d.id === settings.deckVersion) ?? DECK_VERSIONS[0]!;
  const legend = settings.legend ? (findCard(settings.legend) ?? null) : null;
  const ctx: Context | null = legend ? { deck, legend, order: settings.order, game: settings.game } : null;
  const matchup = ctx ? matchupFor(deck, ctx.legend) : undefined;

  const plans = ctx ? plansFor(ctx, matchup) : [];
  const [planId, setPlanId] = useState<string | null>(null);
  const plan = plans.find((p) => p.id === planId) ?? plans[0];
  // Greg's own pre-ban plan, shown beside the adapted one for reference.
  const original =
    deck.id === SHEN_V1 ? undefined : matchup?.sideboard.find((p) => p.deckVersion === SHEN_V1);

  const editKey = `${deck.id}|${legend?.name ?? ""}|${settings.order}`;
  const saved = settings.edits[editKey];
  const swaps: Swaps = saved ? { ins: new Map(saved.ins), outs: new Map(saved.outs) } : planSwaps(plan);
  const setSwaps = (s: Swaps) =>
    update({ edits: { ...settings.edits, [editKey]: { ins: toPairs(s.ins), outs: toPairs(s.outs) } } });
  const reset = () => {
    const rest = { ...settings.edits };
    delete rest[editKey];
    update({ edits: rest });
  };

  const plan_ = ctx ? strategy(ctx, matchup) : {};
  const threatList = useMemo(() => (legend ? threats(legend, matchup) : []), [legend, matchup]);
  const bullets = ctx ? summary(ctx, matchup) : [];
  const kit = legend ? legendKit(legend) : [];
  const deckInfo = DECKS.find((d) => d.id === deck.deckId)!;

  const controls = (
    <div className="rb-controls">
      <div className="rb-mydeck">
        <span className="rb-muted">My deck</span>
        <strong>{deck.legend}</strong>
        <label className="ui-select rb-version">
          <span className="rb-sr">Deck version</span>
          <select
            className="ui-input ui-select__control"
            value={deck.id}
            onChange={(e) => {
              update({ deckVersion: e.target.value });
              setPlanId(null);
            }}
          >
            {DECK_VERSIONS.map((v) => (
              <option key={v.id} value={v.id}>
                {deckInfo.name}: {v.label}
                {v.status === "superseded" ? " (not legal now)" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <LegendPicker
        selected={legend}
        exclude={deck.legend}
        onPick={(name) => {
          update({ legend: name });
          setPlanId(null);
        }}
      />
      <div className="rb-toggles">
        <Segmented<TurnOrder>
          label="Turn order"
          value={settings.order}
          options={[
            { value: "first", label: "Going first" },
            { value: "second", label: "Going second" },
          ]}
          onChange={(order) => {
            update({ order });
            setPlanId(null);
          }}
        />
        <Segmented<GameNumber>
          label="Game"
          value={settings.game}
          options={[
            { value: 1, label: "G1" },
            { value: 2, label: "G2" },
            { value: 3, label: "G3" },
          ]}
          onChange={(game) => update({ game })}
        />
      </div>
    </div>
  );

  const summarySection = ctx && (
    <Section id="summary" title={SECTION_TITLES.summary}>
      <p className="rb-difficulty">
        Difficulty: <strong>{DIFFICULTY_LABEL[matchup?.difficulty.level ?? "unknown"]}</strong>.{" "}
        <span className="rb-muted">{DIFFICULTY_NOTE}</span>
      </p>
      {matchup?.caveats.map((c) => (
        <p key={c} className="ui-notice ui-notice--warn rb-notice">
          {c}
        </p>
      ))}
      <ul className="rb-notes rb-summary" aria-label="Summary">
        {bullets.map((b) => (
          <li key={b.text}>
            <p>{b.text}</p>
            {b.provenance && <Prov p={b.provenance} />}
          </li>
        ))}
      </ul>
    </Section>
  );

  const fmt = (
    <Section id="format" title={SECTION_TITLES.format}>
      <p>
        <strong>{FORMAT.name}</strong>, ban list of {formatDate(BAN_LIST.effective)}.{" "}
        <span className="rb-muted">{BAN_LIST.circuit}</span>
      </p>
      <ul className="rb-bullets">
        {FORMAT.notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <details className="rb-disclosure">
        <summary>
          Banned: {BAN_LIST.cards.length} cards, {BAN_LIST.battlefields.length} battlefields
        </summary>
        <p className="rb-h3">Cards</p>
        <p>{BAN_LIST.cards.join(", ")}.</p>
        <p className="rb-h3">Battlefields</p>
        <p>{BAN_LIST.battlefields.join(", ")}.</p>
        {BAN_LIST.notes.map((n) => (
          <p key={n} className="rb-muted">
            {n}
          </p>
        ))}
        <ul className="rb-bullets">
          {BAN_LIST.history.map((h) => {
            const src = SOURCES.find((s) => s.id === h.sourceId);
            return (
              <li key={h.date}>
                {formatDate(h.date)}:{" "}
                <a href={src?.url} target="_blank" rel="noopener noreferrer">
                  {src?.title}
                </a>
              </li>
            );
          })}
        </ul>
      </details>
    </Section>
  );

  const about = (
    <>
      <Section id="sources" title={SECTION_TITLES.sources}>
        <ul className="rb-sources">
          {SOURCES.map((s) => (
            <li key={s.id}>
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                {s.title}
              </a>{" "}
              <span className="rb-muted">
                {s.publisher}, {SOURCE_TYPE_LABEL[s.type]}
                {s.published ? `, ${formatDate(s.published)}` : ""}
              </span>
              {s.note && <p className="rb-muted">{s.note}</p>}
            </li>
          ))}
        </ul>
        <p className="rb-muted">
          Card data: {SOURCES[0]!.title}, snapshot of {formatDate(SNAPSHOT.source.fetchedAt)}.
        </p>
      </Section>
      <Section id="about" title={SECTION_TITLES.about}>
        {DISCLAIMER.map((d) => (
          <p key={d}>{d}</p>
        ))}
      </Section>
    </>
  );

  if (settings.quick && ctx) {
    return (
      <div className="rb rb--quick">
        <QuickBar quick onQuick={(quick) => update({ quick })} />
        {controls}
        {summarySection}
        <Section id="threats" title={SECTION_TITLES.threats}>
          <ThreatLibrary list={threatList.filter((t) => t.note)} deck={deck} limit={6} />
        </Section>
        <Section id="mulligan" title={SECTION_TITLES.mulligan}>
          <StrategyBlock plan={plan_} keys={["battlefield", "opening", "mulligan"]} />
        </Section>
        <p className="rb-muted rb-foot">{DISCLAIMER_SHORT}</p>
      </div>
    );
  }

  return (
    <div className="rb">
      <p className="rb-intro">{INTRO}</p>
      <p className="rb-muted">{DISCLAIMER_SHORT}</p>
      <QuickBar quick={settings.quick} onQuick={(quick) => update({ quick })} disabled={!ctx} />
      {controls}

      {!ctx ? (
        <>
          <p className="ui-notice ui-notice--info rb-notice">
            Choose the opponent's legend to see the matchup.
          </p>
          {fmt}
          {about}
        </>
      ) : (
        <div className="rb-layout">
          <div className="rb-col rb-col--a">
            <div className="rb-o1">{summarySection}</div>
            <div className="rb-o4">
              <Section id="mulligan" title={SECTION_TITLES.mulligan}>
                <StrategyBlock plan={plan_} keys={["battlefield", "opening", "mulligan"]} />
              </Section>
            </div>
            <div className="rb-o5">
              <Section id="plan" title={SECTION_TITLES.plan}>
                <StrategyBlock plan={plan_} keys={PLAN_KEYS} />
              </Section>
            </div>
          </div>
          <div className="rb-col rb-col--b">
            <div className="rb-o2">
              <Section id="threats" title={SECTION_TITLES.threats}>
                <ThreatLibrary list={threatList} deck={deck} />
              </Section>
            </div>
            <div className="rb-o3">
              <Section id="sideboard" title={SECTION_TITLES.sideboard}>
                <SideboardPlanner
                  deck={deck}
                  plans={plans}
                  plan={plan}
                  swaps={swaps}
                  game={settings.game}
                  edited={!!saved}
                  original={original}
                  onPlan={(id) => {
                    setPlanId(id);
                    reset();
                  }}
                  onSwaps={setSwaps}
                  onReset={reset}
                />
              </Section>
            </div>
            <div className="rb-o6">
              <Section id="composition" title={SECTION_TITLES.composition}>
                <p className="rb-muted">{COMPOSITION_NOTE}</p>
                <ul className="rb-bullets">
                  {kit.map((c) => (
                    <li key={c.name}>
                      {c.name} <span className="rb-muted">({typeLine(c)})</span>
                    </li>
                  ))}
                </ul>
                <p className="rb-muted">
                  This is not their actual deck: it is what any {legend!.name.split(",")[0]} deck can include.
                </p>
              </Section>
            </div>
            <div className="rb-o7">
              <Section id="interactions" title={SECTION_TITLES.interactions}>
                <Notes notes={plan_.interactions ?? []} />
                <ul className="rb-notes">
                  {[...SHEN_INTERACTIONS, ...(matchup?.interactions ?? [])].map((i) => (
                    <li key={i.text}>
                      <p>
                        <strong>{i.cards.join(" + ")}:</strong> {i.text}
                      </p>
                      <Prov p={i.provenance} />
                    </li>
                  ))}
                </ul>
                {STALE_ARCHETYPES.map((s) => (
                  <p key={s.name} className="rb-muted">
                    <strong>{s.name}.</strong> {s.note}
                  </p>
                ))}
              </Section>
            </div>
          </div>
          <div className="rb-o8 rb-wide">
            {fmt}
            <Section id="deck" title={`${deckInfo.name}: ${deck.label}`}>
              <p>
                {deckInfo.pilot}, {formatDate(deck.date)}. <StatusBadge status={deck.provenance.status} />
              </p>
              <ul className="rb-bullets">
                {deck.changes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <Prov p={deck.provenance} />
            </Section>
            {about}
          </div>
        </div>
      )}
    </div>
  );
}

function QuickBar({
  quick,
  onQuick,
  disabled,
}: {
  quick: boolean;
  onQuick: (q: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="ui-switch rb-quick">
      <input
        className="ui-switch__input"
        type="checkbox"
        role="switch"
        checked={quick}
        disabled={disabled}
        onChange={(e) => onQuick(e.target.checked)}
      />
      <span className="ui-switch__label">Quick reference</span>
    </label>
  );
}
