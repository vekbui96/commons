import { useId, useRef, type ReactNode } from "react";
import { cx } from "@/ui";
import { DOMAIN_NAMES, GLOSSARY, keywordsOf, segments, SNAPSHOT, timing, typeLine } from "./cards";
import { DECK_VERSIONS } from "./content/decks";
import { FORMAT } from "./content/format";
import { SOURCE_BY_ID } from "./content/sources";
import { formatDate } from "./helpers";
import type { Card, Provenance } from "./model";
import { SOURCE_TYPE_LABEL, STATUS_LABEL } from "./parts";

/** AI analysis is dashed and unverified is outlined, so they read apart from sourced advice at a glance. */
const TONE: Record<Provenance["status"], string> = {
  "verified-official": "ui-badge--ok",
  "creator-guide": "",
  community: "",
  "ai-analysis": "ui-badge--dashed ui-badge--warn",
  unverified: "ui-badge--outline ui-badge--warn",
};

/** Full class names, so the style guard can see every ui-* class used. */
const DOMAIN_BADGE: Record<string, string> = {
  fury: "ui-badge--domain-fury",
  calm: "ui-badge--domain-calm",
  mind: "ui-badge--domain-mind",
  body: "ui-badge--domain-body",
  chaos: "ui-badge--domain-chaos",
  order: "ui-badge--domain-order",
};

export function DomainBadges({ domains }: { domains: string[] }) {
  if (!domains.length) return <span className="rb-muted">Domain not listed in the official data</span>;
  return (
    <span className="rb-badges">
      {domains.map((d) => (
        <span key={d} className={cx("ui-badge ui-badge--sm", DOMAIN_BADGE[d] ?? "ui-badge--neutral")}>
          {DOMAIN_NAMES[d] ?? d}
        </span>
      ))}
    </span>
  );
}

export function StatusBadge({ status }: { status: Provenance["status"] }) {
  return <span className={cx("ui-badge ui-badge--sm", TONE[status])}>{STATUS_LABEL[status]}</span>;
}

/**
 * The label every recommendation carries; opens to show the full source metadata.
 * `inline`: just the status chip, at the end of a line of text (the summary).
 */
export function Prov({ p, inline }: { p: Provenance; inline?: boolean }) {
  const src = SOURCE_BY_ID.get(p.sourceId);
  const deck = DECK_VERSIONS.find((d) => d.id === p.deckVersion);
  const who = src?.publisher ?? "Unknown source";
  return (
    <details className={cx("ui-disclosure ui-disclosure--quiet rb-prov", inline && "rb-prov--inline")}>
      <summary className="ui-disclosure__summary">
        <StatusBadge status={p.status} />
        {inline ? (
          <span className="rb-sr">, source: {who}</span>
        ) : (
          <span className="rb-prov__who">{who}</span>
        )}
      </summary>
      <dl className="ui-disclosure__body rb-prov__meta">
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

/** "7E 3P 6 Might", read out as "7 energy, 3 power, 6 Might". */
export function Costs({ card }: { card: Card }) {
  const bits: ReactNode[] = [];
  const words: string[] = [];
  if (card.energy !== null) {
    bits.push(<span key="e">{card.energy}E</span>);
    words.push(`${card.energy} energy`);
  }
  if (card.power) {
    bits.push(<span key="p">{card.power}P</span>);
    words.push(`${card.power} power`);
  }
  if (card.might !== null) {
    bits.push(<span key="m">{card.might} Might</span>);
    words.push(`${card.might} Might`);
  }
  if (!bits.length) return null;
  return (
    <span className="rb-costs num">
      <span className="rb-costs__short" aria-hidden="true">
        {bits}
      </span>
      <span className="rb-sr">{words.join(", ")}</span>
    </span>
  );
}

export function CardThumb({ card, size = "sm", eager }: { card: Card; size?: "sm" | "md"; eager?: boolean }) {
  if (!card.image)
    return <span className={cx("rb-thumb", `rb-thumb--${size}`, "rb-thumb--none")} aria-hidden="true" />;
  return (
    <img
      className={cx("rb-thumb", `rb-thumb--${size}`)}
      src={card.image}
      alt=""
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      width={size === "sm" ? 40 : 64}
      height={size === "sm" ? 56 : 89}
    />
  );
}

/** A 96px card thumb that opens the full card art in a sheet; focus returns to the thumb. */
export function CardArt({ card }: { card: Card }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  if (!card.image) return null;
  return (
    <>
      <button
        ref={opener}
        type="button"
        className="rb-art"
        aria-label={`Show the ${card.name} card`}
        onClick={() => dialog.current?.showModal?.()}
      >
        <img src={card.image} alt="" loading="lazy" decoding="async" width={96} height={134} />
      </button>
      <dialog
        ref={dialog}
        className="ui-dialog ui-dialog--sheet"
        aria-labelledby={titleId}
        onClose={() => opener.current?.focus()}
        onClick={(e) => {
          // A click on the backdrop (the dialog element itself) closes it.
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="ui-dialog__body rb-art__sheet">
          <h2 className="ui-dialog__title" id={titleId}>
            {card.name}
          </h2>
          <img
            className="rb-art__full"
            src={card.image}
            alt={`${card.name} card`}
            loading="lazy"
            decoding="async"
            width={372}
            height={520}
          />
          <div className="ui-dialog__actions">
            <button
              type="button"
              className="ui-button ui-button--secondary"
              onClick={() => dialog.current?.close()}
            >
              Close
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}

/** The card itself: art thumb (opens the full card), type line, official text, keywords, timing. */
export function CardFacts({ card, children }: { card: Card; children?: ReactNode }) {
  const kws = keywordsOf(card);

  return (
    <div className="rb-facts">
      <CardArt card={card} />
      <div className="rb-facts__body">
        <p className="rb-muted">
          {typeLine(card)}
          {card.typeFrom === "image-alt-text" && " (from the official image text)"}
          {card.might !== null && ` · ${card.might} Might`} · <span className="num">{card.id}</span>
        </p>
        <DomainBadges domains={card.domains} />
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
