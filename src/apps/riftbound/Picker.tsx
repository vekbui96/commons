import { useId, useMemo, useState } from "react";
import { Input } from "@/ui";
import { LEGENDS } from "./cards";
import { DomainIcons } from "./bits";
import { MATCHUPS } from "./content/matchups";
import type { Card } from "./model";
import { resultFor } from "./view";

const TIER_RANK: Record<string, number> = { S: 0, A: 1, B: 2, Watch: 3 };

/** Legends people are playing (and ones with notes) first, then A to Z. */
function ordered(): Card[] {
  const noted = new Set(MATCHUPS.map((m) => m.enemyLegend));
  const rank = (c: Card) => {
    const r = resultFor(c);
    return (noted.has(c.name) ? 0 : 10) + (r ? (TIER_RANK[r.result.tier] ?? 4) : 5);
  };
  return [...LEGENDS].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export function LegendPicker({
  selected,
  exclude,
  onPick,
}: {
  selected: Card | null;
  exclude: string;
  onPick: (name: string) => void;
}) {
  const [open, setOpen] = useState(selected === null);
  const [q, setQ] = useState("");
  const searchId = useId();
  const all = useMemo(ordered, []);
  const noted = useMemo(() => new Set(MATCHUPS.map((m) => m.enemyLegend)), []);
  const query = q.trim().toLowerCase();
  const shown = all.filter(
    (c) =>
      c.name !== exclude &&
      (!query ||
        c.name.toLowerCase().includes(query) ||
        c.domains.some((d) => d.startsWith(query)) ||
        c.tags.some((t) => t.toLowerCase().includes(query))),
  );

  return (
    <div className="rb-picker">
      <div className="rb-picker__current">
        {selected ? (
          <>
            {selected.image && (
              <img className="rb-picker__art" src={selected.image} alt="" width={56} height={56} />
            )}
            <div className="rb-picker__name">
              <span className="rb-muted">Opponent</span>
              <strong>{selected.name}</strong>
              <DomainIcons domains={selected.domains} />
            </div>
          </>
        ) : (
          <div className="rb-picker__name">
            <span className="rb-muted">Opponent</span>
            <strong>Choose their legend</strong>
          </div>
        )}
        <button
          type="button"
          className="ui-button ui-button--secondary"
          aria-expanded={open}
          aria-controls={`${searchId}-list`}
          onClick={() => setOpen(!open)}
        >
          {open ? "Close" : "Change"}
        </button>
      </div>

      {open && (
        <div className="rb-picker__panel">
          <label className="ui-field__label" htmlFor={searchId}>
            Search legends
          </label>
          <Input
            id={searchId}
            type="search"
            value={q}
            placeholder="Name, champion or domain"
            autoComplete="off"
            onChange={(e) => setQ(e.target.value)}
          />
          <ul className="rb-legends" id={`${searchId}-list`} aria-label="Legends">
            {shown.map((c) => {
              const r = resultFor(c);
              return (
                <li key={c.name}>
                  <button
                    type="button"
                    className="rb-legend"
                    aria-pressed={selected?.name === c.name}
                    onClick={() => {
                      onPick(c.name);
                      setOpen(false);
                      setQ("");
                    }}
                  >
                    {c.image && (
                      <img src={c.image} alt="" loading="lazy" decoding="async" width={72} height={72} />
                    )}
                    <span className="rb-legend__name">{c.name}</span>
                    <span className="rb-legend__meta">
                      <DomainIcons domains={c.domains} />
                      {r && (
                        <span className="ui-badge ui-badge--sm">
                          {r.result.tier === "Watch" ? "Watch" : `${r.result.tier} tier`}
                        </span>
                      )}
                      {noted.has(c.name) && <span className="ui-badge ui-badge--sm ui-badge--ok">Notes</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {shown.length === 0 && <p className="rb-muted">No legend matches "{q}".</p>}
        </div>
      )}
    </div>
  );
}
