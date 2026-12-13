import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { findCard, legendKit, LEGENDS, SNAPSHOT, typeLine } from "./cards";
import { cx } from "@/ui";
import { Prov, Section, StatusBadge } from "./bits";
import { formatDate } from "./helpers";
import { DECK_VERSIONS, DECKS, SHEN_INTERACTIONS, SHEN_V1, SHEN_V2 } from "./content/decks";
import { BAN_LIST, FORMAT } from "./content/format";
import { STALE_ARCHETYPES } from "./content/matchups";
import { SOURCES } from "./content/sources";
import { planSwaps, type Swaps } from "./deck";
import type { GameNumber, Note, StrategyKey } from "./model";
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
import { MatchupBar } from "./Bar";
import { LegendPanel } from "./Picker";
import { G1Preview, SideboardPlanner, SwapSummary } from "./Sideboard";
import { load, save, type Settings } from "./storage";
import { ThreatLibrary } from "./Threats";
import { condense, matchupFor, plansFor, resultFor, strategy, summary, threats, type Context } from "./view";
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
          {n.text} <Prov p={n.provenance} inline />
        </li>
      ))}
    </ul>
  );
}

function StrategyBlock({
  plan: full,
  keys,
  skip,
}: {
  plan: Partial<Record<StrategyKey, Note[]>>;
  keys: StrategyKey[];
  /** Notes already shown above (quick reference: the summary's battlefield line). */
  skip?: Set<string>;
}) {
  const plan = skip
    ? Object.fromEntries(Object.entries(full).map(([k, ns]) => [k, ns.filter((n) => !skip.has(n.text))]))
    : full;
  const filled = keys.filter((k) => plan[k]?.length);
  const empty = keys.filter((k) => !full[k]?.length);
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

const toPairs = (m: Map<string, number>) => [...m];

/** Height of the site header and the matchup bar, kept on the root as CSS variables. */
function useStickyOffsets(root: RefObject<HTMLDivElement>, bar: RefObject<HTMLDivElement>) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const header = document.querySelector(".ui-header");
    const set = () => {
      el.style.setProperty("--rb-head", `${Math.ceil(header?.getBoundingClientRect().height ?? 0)}px`);
      el.style.setProperty("--rb-bar", `${Math.ceil(bar.current?.getBoundingClientRect().height ?? 0)}px`);
    };
    set();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(set);
    if (header) ro.observe(header);
    if (bar.current) ro.observe(bar.current);
    return () => ro.disconnect();
  }, [root, bar]);
}

/** Open the connection to Riot's card CDN while the route is mounted, so the first art arrives sooner. */
function usePreconnect() {
  useEffect(() => {
    const img = LEGENDS.find((c) => c.image)?.image;
    if (!img) return;
    const link = document.createElement("link");
    link.rel = "preconnect";
    link.href = new URL(img).origin;
    link.crossOrigin = "";
    document.head.appendChild(link);
    return () => link.remove();
  }, []);
}

const JUMPS_FULL = [
  { id: "summary", label: "Summary" },
  { id: "threats", label: "Threats" },
  { id: "sideboard", label: "Sideboard" },
  { id: "mulligan", label: "Mulligan" },
  { id: "plan", label: "Plan" },
  { id: "composition", label: "More" },
];
const JUMPS_QUICK = [
  { id: "summary", label: "Summary" },
  { id: "sideboard", label: "Sideboard" },
  { id: "threats", label: "Threats" },
  { id: "mulligan", label: "Mulligan" },
];

/** The section whose heading last passed under the sticky bar (for aria-current on the jump links). */
function useCurrentSection(ids: string[]): string | null {
  const [current, setCurrent] = useState<string | null>(null);
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    const list = key.split(",");
    let frame = 0;
    const measure = () => {
      frame = 0;
      const root = document.querySelector<HTMLElement>(".rb");
      const head = document.querySelector(".ui-header")?.getBoundingClientRect().bottom ?? 0;
      const bar = root?.querySelector(".rb-bar");
      const line = (barAbove(root) ? (bar?.getBoundingClientRect().bottom ?? head) : head) + 24;
      let hit: string | null = null;
      let best = -Infinity;
      for (const id of list) {
        const top = document.getElementById(`rb-sec-${id}`)?.getBoundingClientRect().top;
        if (top !== undefined && top <= line && top > best) {
          best = top;
          hit = id;
        }
      }
      setCurrent(hit ?? list[0]!);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [key]);
  return current;
}

/** True when the sticky bar sits above the content (phone); false when it is the side rail. */
function barAbove(root: HTMLElement | null | undefined): boolean {
  const bar = root?.querySelector(".rb-bar.is-sticky");
  const main = root?.querySelector(".rb-main");
  if (!bar || !main) return false;
  return bar.getBoundingClientRect().right > main.getBoundingClientRect().left;
}

/** Scroll a section's heading to just under the sticky header and bar. */
function scrollToSection(id: string, focus = false) {
  const sec = document.getElementById(`rb-sec-${id}`);
  if (!sec) return;
  const root = sec.closest<HTMLElement>(".rb");
  // Measured now, not from the CSS variables: right after a pick the bar has just grown
  // (jump links) and the ResizeObserver has not reported it yet.
  const head = document.querySelector(".ui-header")?.getBoundingClientRect().height ?? 0;
  const sticky = barAbove(root) ? (root?.querySelector(".rb-bar")?.getBoundingClientRect().height ?? 0) : 0;
  const offset = head + sticky + 12;
  const top = sec.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top: Math.max(0, top) });
  if (focus) document.getElementById(`rb-${id}`)?.focus({ preventScroll: true });
}

export default function RiftboundApp() {
  const [settings, setSettings] = useState<Settings>(() => load(SHEN_V2));
  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));
  useEffect(() => save(settings), [settings]);

  const deck = DECK_VERSIONS.find((d) => d.id === settings.deckVersion) ?? DECK_VERSIONS[0]!;
  const legend = settings.legend ? (findCard(settings.legend) ?? null) : null;
  const ctx: Context | null = legend ? { deck, legend, order: settings.order, game: settings.game } : null;
  const matchup = ctx ? matchupFor(deck, ctx.legend) : undefined;

  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  useStickyOffsets(rootRef, barRef);
  usePreconnect();
  const panelId = useId();
  const [picking, setPicking] = useState(!legend);
  const [pickFocus, setPickFocus] = useState(false);
  // After a pick or a game change, where to scroll once the new content has rendered.
  const pending = useRef<{ id: string; focus: boolean } | null>(null);
  useEffect(() => {
    if (!pending.current) return;
    const { id, focus } = pending.current;
    pending.current = null;
    scrollToSection(id, focus);
  });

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

  const jumps = !ctx ? [] : settings.quick ? JUMPS_QUICK : JUMPS_FULL;
  const current = useCurrentSection(jumps.map((j) => j.id));

  const setGame = (game: GameNumber) => {
    if (game === settings.game) return;
    update({ game });
    // Between games the swaps are the job: bring them into view.
    if (game > 1) pending.current = { id: "sideboard", focus: false };
  };

  const bar = (
    <MatchupBar
      barRef={barRef}
      legend={legend}
      sticky={!!ctx && !picking}
      picking={picking}
      panelId={panelId}
      onTogglePicker={() => {
        const open = !picking;
        setPicking(open);
        setPickFocus(open);
        // The picker opens above the content: bring it into view.
        if (open) window.scrollTo({ top: 0 });
      }}
      quick={settings.quick && !!ctx}
      onQuick={(quick) => update({ quick })}
      order={settings.order}
      onOrder={(order) => {
        update({ order });
        setPlanId(null);
      }}
      game={settings.game}
      onGame={setGame}
      deckLabel={`${deckInfo.name}: ${deck.label}`}
      onDeck={() => scrollToSection("deck", true)}
      sections={jumps}
      current={current}
      onJump={(id) => scrollToSection(id, true)}
    />
  );

  const panel = picking && (
    <LegendPanel
      id={panelId}
      selected={legend}
      exclude={deck.legend}
      autoFocus={pickFocus}
      onPick={(name) => {
        update({ legend: name });
        setPlanId(null);
        setPicking(false);
        pending.current = { id: "summary", focus: true };
      }}
    />
  );

  const deckSelect = (
    <label className="ui-select rb-version">
      <span className="ui-field__label">Deck version</span>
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
  );

  // The summary drops "Watch for" lines about threats listed right below it (top 3).
  const condensed = condense(bullets, threatList.filter((t) => t.note).slice(0, 3));
  const tier = condensed.tier;
  const summarySection = ctx && (
    <Section id="summary" title={SECTION_TITLES.summary}>
      <div className="rb-verdict">
        {tier && (
          <details className="ui-disclosure rb-chipinfo">
            <summary className="ui-disclosure__summary">
              <span className="ui-badge">
                {resultFor(ctx.legend)!.result.tier === "Watch"
                  ? "Watch list"
                  : `${resultFor(ctx.legend)!.result.tier} tier`}{" "}
                (whole field)
              </span>
            </summary>
            <div className="ui-disclosure__body">
              <p>{tier.text}</p>
              {tier.provenance && <Prov p={tier.provenance} />}
            </div>
          </details>
        )}
        <details className="ui-disclosure rb-chipinfo">
          <summary className="ui-disclosure__summary">
            <span className="ui-badge">
              Difficulty: {DIFFICULTY_LABEL[matchup?.difficulty.level ?? "unknown"]}
            </span>
          </summary>
          <div className="ui-disclosure__body">
            <p className="rb-muted">{DIFFICULTY_NOTE}</p>
          </div>
        </details>
      </div>
      {matchup?.caveats.map((c) => (
        <p key={c} className="rb-caveat">
          <span className="ui-badge ui-badge--sm ui-badge--warn">Note</span> {c}
        </p>
      ))}
      <ul className="rb-summary" aria-label="Summary">
        {condensed.lines.map((b) => (
          <li key={b.text}>
            {b.text} {b.provenance && <Prov p={b.provenance} inline />}
          </li>
        ))}
      </ul>
    </Section>
  );

  const mulligan = (
    <Section id="mulligan" title={SECTION_TITLES.mulligan}>
      <StrategyBlock
        plan={plan_}
        keys={["battlefield", "opening", "mulligan"]}
        skip={settings.quick ? new Set(condensed.lines.map((b) => b.text)) : undefined}
      />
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
      <details className="ui-disclosure">
        <summary className="ui-disclosure__summary">
          Banned: {BAN_LIST.cards.length} cards, {BAN_LIST.battlefields.length} battlefields
        </summary>
        <div className="ui-disclosure__body">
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
        </div>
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

  const disclaimer = <p className="rb-muted rb-disclaimer">{DISCLAIMER_SHORT}</p>;

  let content;
  if (!ctx) {
    content = (
      <>
        <p className="ui-notice ui-notice--info rb-notice">
          Choose the opponent's legend to see the matchup.
        </p>
        <div className="rb-mydeck">
          <p>
            My deck: <strong>{deck.legend}</strong>
          </p>
          {deckSelect}
        </div>
        {fmt}
        {about}
      </>
    );
  } else if (settings.quick) {
    content = (
      <>
        {summarySection}
        <Section id="sideboard" title={SECTION_TITLES.sideboard}>
          {settings.game === 1 ? (
            <G1Preview plan={plan} swaps={swaps} onGame={setGame} />
          ) : (
            <SwapSummary
              deck={deck}
              plan={plan}
              swaps={swaps}
              edited={!!saved}
              game={settings.game}
              order={settings.order}
            />
          )}
        </Section>
        <Section id="threats" title={SECTION_TITLES.threats}>
          <ThreatLibrary list={threatList.filter((t) => t.note)} deck={deck} limit={3} />
        </Section>
        {mulligan}
      </>
    );
  } else {
    content = (
      <div className="rb-layout">
        <div className="rb-col rb-col--a">
          <div className="rb-o1">{summarySection}</div>
          <div className="rb-o4">{mulligan}</div>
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
                order={settings.order}
                edited={!!saved}
                original={original}
                onPlan={(id) => {
                  setPlanId(id);
                  reset();
                }}
                onSwaps={setSwaps}
                onReset={reset}
                onGame={setGame}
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
            {deckSelect}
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
    );
  }

  return (
    // The Riftbound theme (dark, gold accent) on this subtree only; the Commons shell keeps its own.
    <div
      className={cx("rb", ctx && "rb--matchup", settings.quick && ctx && "rb--quick")}
      data-theme="riftbound"
      ref={rootRef}
    >
      {!ctx && <p className="rb-intro">{INTRO}</p>}
      {!ctx && disclaimer}
      {bar}
      <div className="rb-main">
        {ctx && disclaimer}
        {panel}
        {content}
      </div>
    </div>
  );
}
