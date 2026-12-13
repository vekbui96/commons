import type { ReactNode } from "react";
import { cx } from "@/ui";
import {
  DOMAIN_NAMES,
  GLOSSARY,
  keywordsOf,
  resourcesNeeded,
  segments,
  SNAPSHOT,
  timing,
  typeLine,
} from "./cards";
import { DECK_VERSIONS } from "./content/decks";
import { FORMAT } from "./content/format";
import { SOURCE_BY_ID } from "./content/sources";
import { formatDate } from "./helpers";
import type { Card, Provenance } from "./model";
import { SOURCE_TYPE_LABEL, STATUS_LABEL } from "./parts";

const TONE: Record<Provenance["status"], string> = {
  "verified-official": "ui-badge--ok",
  "creator-guide": "",
  community: "",
  "ai-analysis": "ui-badge--warn",
  unverified: "ui-badge--warn",
};

export function StatusBadge({ status }: { status: Provenance["status"] }) {
  return <span className={cx("ui-badge ui-badge--sm", TONE[status])}>{STATUS_LABEL[status]}</span>;
}

/** The label every recommendation carries; opens to show the full source metadata. */
export function Prov({ p }: { p: Provenance }) {
  const src = SOURCE_BY_ID.get(p.sourceId);
  const deck = DECK_VERSIONS.find((d) => d.id === p.deckVersion);
  return (
    <details className="rb-prov">
      <summary>
        <StatusBadge status={p.status} />
        <span className="rb-prov__who">{src?.publisher ?? "Unknown source"}</span>
      </summary>
      <dl className="rb-prov__meta">
        <div>
          <dt>Source</dt>
          <dd>
            {src ? (
              <a href={src.url} target="_blank" rel="noopener noreferrer">
                {src.title}
              </a>
            ) : (
              "Unknown"
            )}
          </dd>
        </div>
        <div>
          <dt>Type</dt>
          <dd>{src ? SOURCE_TYPE_LABEL[src.type] : "Unknown"}</dd>
        </div>
        <div>
          <dt>Checked</dt>
          <dd>{formatDate(p.lastVerified)}</dd>
        </div>
        <div>
          <dt>Format</dt>
          <dd>
            {FORMAT.name}, bans of {formatDate(FORMAT.effective)}
          </dd>
        </div>
        <div>
          <dt>Deck version</dt>
          <dd>{deck ? deck.label : "Any"}</dd>
        </div>
        <div>
          <dt>Confidence</dt>
          <dd>{p.confidence[0]!.toUpperCase() + p.confidence.slice(1)}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{STATUS_LABEL[p.status]}</dd>
        </div>
      </dl>
    </details>
  );
}

export function DomainIcons({ domains }: { domains: string[] }) {
  const shown = domains.filter((d) => d !== "colorless");
  if (!shown.length) return null;
  return (
    <span className="rb-domains">
      {shown.map((d) => {
        const icon = SNAPSHOT.domains[d]?.icon;
        const name = DOMAIN_NAMES[d] ?? d;
        return icon ? (
          <img
            key={d}
            className="rb-domain"
            src={icon}
            alt={name}
            title={name}
            width={16}
            height={16}
            loading="lazy"
          />
        ) : (
          <span key={d}>{name}</span>
        );
      })}
    </span>
  );
}

/** Official card text with its symbols and keywords drawn inline. */
export function CardText({ text }: { text: string }) {
  if (!text) return <p className="rb-muted">No ability text.</p>;
  return (
    <p className="rb-text">
      {segments(text).map((s, i) => {
        switch (s.kind) {
          case "text":
            return <span key={i}>{s.text}</span>;
          case "might":
            return (
              <span key={i} className="rb-sym">
                Might
              </span>
            );
          case "exhaust":
            return (
              <span key={i} className="rb-sym">
                Exhaust
              </span>
            );
          case "energy":
            return (
              <span key={i} className="rb-sym num" title={`${s.n} energy`}>
                {s.n}E
              </span>
            );
          case "rune":
            return s.domain === "rainbow" ? (
              <span key={i} className="rb-sym">
                1P
              </span>
            ) : (
              <span key={i} className="rb-sym">
                <DomainIcons domains={[s.domain]} />P
              </span>
            );
          case "keyword":
            return (
              <span key={i} className="rb-kw" title={GLOSSARY.get(s.text.replace(/\s+\d+$/, ""))}>
                {s.text}
              </span>
            );
        }
      })}
    </p>
  );
}

export function Costs({ card }: { card: Card }) {
  const bits: ReactNode[] = [];
  if (card.energy !== null) bits.push(<span key="e">{card.energy}E</span>);
  if (card.power) bits.push(<span key="p">{card.power}P</span>);
  if (card.might !== null) bits.push(<span key="m">{card.might} Might</span>);
  if (!bits.length) return null;
  return <span className="rb-costs num">{bits}</span>;
}

export function CardThumb({ card, size = "sm" }: { card: Card; size?: "sm" | "md" }) {
  if (!card.image)
    return <span className={cx("rb-thumb", `rb-thumb--${size}`, "rb-thumb--none")} aria-hidden="true" />;
  return (
    <img
      className={cx("rb-thumb", `rb-thumb--${size}`)}
      src={card.image}
      alt=""
      loading="lazy"
      decoding="async"
      width={size === "sm" ? 40 : 64}
      height={size === "sm" ? 56 : 89}
    />
  );
}

/** Full card facts: the expandable body of a card row. */
export function CardFacts({ card, children }: { card: Card; children?: ReactNode }) {
  const kws = keywordsOf(card);
  return (
    <div className="rb-facts">
      {card.image && (
        <a className="rb-facts__art" href={card.image} target="_blank" rel="noopener noreferrer">
          <img
            src={card.image}
            alt={`${card.name} card`}
            loading="lazy"
            decoding="async"
            width={186}
            height={260}
          />
        </a>
      )}
      <div className="rb-facts__body">
        <dl className="rb-stats">
          <div>
            <dt>Type</dt>
            <dd>
              {typeLine(card)}
              {card.typeFrom === "image-alt-text" && " (from the official image text)"}
            </dd>
          </div>
          <div>
            <dt>Domain</dt>
            <dd>
              {card.domains.length
                ? card.domains.map((d) => DOMAIN_NAMES[d] ?? d).join(", ")
                : "Not listed in the official data"}
            </dd>
          </div>
          <div>
            <dt>Cost</dt>
            <dd className="num">{resourcesNeeded(card)}</dd>
          </div>
          {card.might !== null && (
            <div>
              <dt>Might</dt>
              <dd className="num">{card.might}</dd>
            </div>
          )}
          <div>
            <dt>Card</dt>
            <dd className="num">{card.id}</dd>
          </div>
        </dl>
        <CardText text={card.text} />
        {kws.length > 0 && (
          <dl className="rb-glossary">
            {kws.map((k) => (
              <div key={k.keyword}>
                <dt>{k.keyword}</dt>
                <dd>{k.meaning}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="rb-muted">When: {timing(card)}</p>
        {children}
      </div>
    </div>
  );
}

export function Section({
  id,
  title,
  children,
  aside,
}: {
  id: string;
  title: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="rb-section" aria-labelledby={`rb-${id}`} id={`rb-sec-${id}`}>
      <div className="rb-section__head">
        <h2 id={`rb-${id}`} tabIndex={-1}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
