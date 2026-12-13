import { useState } from "react";
import { CATEGORY_NAMES, CATEGORY_ORDER, resourcesNeeded, type ThreatCategory } from "./cards";
import { CardFacts, CardThumb, Costs, DomainIcons, Prov } from "./bits";
import { answersIn, domainEdge } from "./helpers";
import type { DeckVersion } from "./model";
import { LEVEL_LABEL, PRIORITY_LABEL } from "./parts";
import { short, type Threat } from "./view";

const ORIGIN_LABEL = {
  kit: "Only this legend plays it",
  named: "Named by a source",
  legend: "Their legend",
} as const;

const THREAT_BADGE = {
  critical: "ui-badge--threat-critical",
  high: "ui-badge--threat-high",
  medium: "ui-badge--threat-medium",
  low: "ui-badge--threat-low",
} as const;

/** A text marker so Critical and High differ without colour. */
const LEVEL_MARK = { critical: " ▲▲", high: " ▲", medium: "", low: "" } as const;

export function ThreatRow({ t, deck, eager }: { t: Threat; deck: DeckVersion; eager?: boolean }) {
  const answers = answersIn(t.card, deck);
  return (
    <li className={`rb-threat ${domainEdge(t.card.domains)}`}>
      <details>
        <summary className="rb-row">
          <CardThumb card={t.card} eager={eager} />
          <span className="rb-row__main">
            <span className="rb-row__title">{t.card.name}</span>
            <span className="rb-row__sub">
              <DomainIcons domains={t.card.domains} />
              <Costs card={t.card} />
            </span>
            <span className="rb-row__why">{t.note ? short(t.note.why) : ORIGIN_LABEL[t.origin]}</span>
          </span>
          {t.note ? (
            <span className={`ui-badge ui-badge--sm ${THREAT_BADGE[t.note.level]}`}>
              {LEVEL_LABEL[t.note.level]}
              <span aria-hidden="true">{LEVEL_MARK[t.note.level]}</span>
            </span>
          ) : (
            <span className="ui-badge ui-badge--sm">Not rated</span>
          )}
        </summary>
        <div className="rb-threat__body">
          {t.note ? (
            <div className="rb-note">
              <p>
                <strong>Threat: {LEVEL_LABEL[t.note.level]}.</strong> {t.note.why}
              </p>
              <p>
                <strong>Play around it:</strong> {t.note.playAround}
              </p>
              <div>
                <strong>Priority:</strong> {PRIORITY_LABEL[t.note.priority]}.{" "}
                <Prov p={t.note.provenance} inline />
              </div>
            </div>
          ) : (
            <p className="rb-muted">No threat rating yet: no source covers this card in this matchup.</p>
          )}
          <div className="rb-note">
            <p>
              <strong>My answers:</strong>{" "}
              {answers.length
                ? answers.map((a, i) => (
                    <span key={a.card}>
                      {i > 0 && "; "}
                      {a.card} {a.how}
                      {a.sideboard && " (sideboard)"}
                    </span>
                  ))
                : "None of the rule-checked answers in this deck apply."}
            </p>
            <p className="rb-muted">
              Matched by rules written from each answer's card text. Always read both cards.
            </p>
          </div>
          <CardFacts card={t.card}>
            <p>
              <strong>They need:</strong> {resourcesNeeded(t.card)}.{" "}
              <span className="rb-muted">{ORIGIN_LABEL[t.origin]}. Copies in lists: not tracked yet.</span>
            </p>
          </CardFacts>
        </div>
      </details>
    </li>
  );
}

export function ThreatLibrary({ list, deck, limit }: { list: Threat[]; deck: DeckVersion; limit?: number }) {
  const [grouped, setGrouped] = useState(false);
  const shown = limit ? list.slice(0, limit) : list;
  const groups = CATEGORY_ORDER.map(
    (c) => [c, list.filter((t) => t.category === c)] as [ThreatCategory, Threat[]],
  ).filter(([, ts]) => ts.length);
  return (
    <div className="rb-threats">
      {!limit && (
        <div className="ui-segmented ui-segmented--lg" role="group" aria-label="Threat order">
          <button
            type="button"
            className="ui-segmented__option"
            aria-pressed={!grouped}
            onClick={() => setGrouped(false)}
          >
            Most dangerous first
          </button>
          <button
            type="button"
            className="ui-segmented__option"
            aria-pressed={grouped}
            onClick={() => setGrouped(true)}
          >
            By category
          </button>
        </div>
      )}
      {grouped && !limit ? (
        groups.map(([c, ts]) => (
          <div key={c}>
            <h3 className="rb-h3">{CATEGORY_NAMES[c]}</h3>
            <ul className="rb-list">
              {ts.map((t) => (
                <ThreatRow key={t.card.name} t={t} deck={deck} />
              ))}
            </ul>
          </div>
        ))
      ) : (
        <ul className="rb-list" aria-label="Threats">
          {shown.map((t, i) => (
            <ThreatRow key={t.card.name} t={t} deck={deck} eager={i < 3} />
          ))}
        </ul>
      )}
      <p className="rb-muted">
        Categories come from the card text. Rated threats come first; unrated ones are listed because only
        this legend can play them.
      </p>
    </div>
  );
}
