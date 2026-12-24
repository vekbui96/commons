import type { ReactElement } from "react";

/**
 * Card art: flat shapes in the playing-card theme's illustration colours (--art-*). Decoration only
 * (hidden from screen readers). An app without its own gets the default art: its initial on shapes
 * picked by its id, so it is always the same card.
 *
 * This file is in the public bundle: only public apps have art here.
 */
export const c = {
  ink: "var(--art-ink)",
  paper: "var(--art-paper)",
  white: "var(--art-white)",
  sand: "var(--art-sand)",
  sun: "var(--art-sun)",
  orange: "var(--art-orange)",
  red: "var(--art-red)",
  pink: "var(--art-pink)",
  violet: "var(--art-violet)",
  cobalt: "var(--art-cobalt)",
  sky: "var(--art-sky)",
  lilac: "var(--art-lilac)",
  mint: "var(--art-mint)",
  lime: "var(--art-lime)",
  teal: "var(--art-teal)",
};

export interface Art {
  ground: string;
  shapes: ReactElement;
}

/** Art by card key. */
export type ArtSet = Readonly<Record<string, Art>>;

export const PUBLIC_ART: ArtSet = {
  cardlens: {
    ground: c.sun,
    shapes: (
      <>
        <rect x="48" y="22" width="66" height="96" rx="6" fill={c.ink} transform="rotate(-14 100 80)" />
        <g transform="rotate(8 100 80)">
          <rect x="70" y="20" width="70" height="100" rx="6" fill={c.paper} stroke={c.ink} strokeWidth="5" />
          <circle cx="105" cy="62" r="20" fill={c.red} />
          <path d="M80 100h50" stroke={c.ink} strokeWidth="6" />
        </g>
        <circle cx="142" cy="96" r="26" fill="none" stroke={c.ink} strokeWidth="9" />
        <path d="m161 115 24 24" stroke={c.ink} strokeWidth="12" strokeLinecap="round" />
      </>
    ),
  },
  riftbound: {
    ground: c.violet,
    shapes: (
      <>
        <path d="M0 150V0h92L70 44l34 24-42 82Z" fill={c.ink} />
        <path d="m104 0-24 46 34 22-40 82h24l42-92-34-20 22-38Z" fill={c.sun} />
        <circle cx="166" cy="38" r="15" fill={c.lilac} />
        <path d="m14 124 20-54 14 38 12-18" fill="none" stroke={c.lilac} strokeWidth="6" />
      </>
    ),
  },
  "resume-tailor": {
    ground: c.mint,
    shapes: (
      <>
        <rect x="46" y="14" width="92" height="150" fill={c.white} />
        <rect x="58" y="28" width="30" height="34" fill={c.ink} />
        <path d="M98 34h28M98 48h28M58 78h68M58 92h52" stroke={c.ink} strokeWidth="6" />
        <path d="M58 110h40" stroke={c.red} strokeWidth="10" />
        <g transform="rotate(38 140 100)">
          <rect x="132" y="42" width="18" height="78" fill={c.red} />
          <path d="M132 120h18l-9 20Z" fill={c.ink} />
        </g>
      </>
    ),
  },
  units: {
    ground: c.sand,
    shapes: (
      <>
        <g transform="rotate(-18 100 75)">
          <rect x="-20" y="56" width="240" height="44" fill={c.sun} />
          {Array.from({ length: 15 }, (_, k) => (
            <path key={k} d={`M${k * 17 - 14} 56v${k % 5 ? 14 : 26}`} stroke={c.ink} strokeWidth="4" />
          ))}
        </g>
        <circle cx="152" cy="118" r="24" fill={c.red} />
        <rect x="142" y="14" width="20" height="100" rx="10" fill={c.red} />
        <rect x="149" y="24" width="6" height="34" rx="3" fill={c.sand} />
      </>
    ),
  },
  portfolio: {
    ground: c.lilac,
    shapes: (
      <>
        <path d="M26 16h40l34 88 34-88h40l-56 124H82Z" fill={c.cobalt} />
        <circle cx="170" cy="112" r="18" fill={c.sun} />
        <path d="M0 142h200" stroke={c.ink} strokeWidth="16" />
      </>
    ),
  },
  "agent-loops": {
    ground: c.orange,
    shapes: (
      <>
        <path d="M-4 108h52V72h52V42h52V12h60v150H-4Z" fill={c.ink} />
        <circle cx="24" cy="92" r="12" fill={c.white} />
        <circle cx="74" cy="56" r="12" fill={c.white} />
        <circle cx="126" cy="26" r="12" fill={c.white} />
        <path d="M172 60v44m-18-18 18 18 18-18" stroke={c.orange} strokeWidth="9" fill="none" />
      </>
    ),
  },
  "home-server": {
    ground: c.sun,
    shapes: (
      <>
        <path d="M100 12 176 66v72H24V66Z" fill={c.ink} />
        <rect x="48" y="74" width="44" height="22" fill={c.white} />
        <rect x="48" y="104" width="44" height="22" fill={c.mint} />
        <rect x="108" y="74" width="42" height="64" fill={c.sun} />
        <circle cx="82" cy="85" r="5" fill={c.red} />
      </>
    ),
  },
  changelog: {
    ground: c.sky,
    shapes: (
      <>
        {[c.ink, c.red, c.white].map((fill, k) => (
          <rect
            key={fill}
            x={26 + k * 18}
            y={92 - k * 34}
            width="112"
            height="48"
            fill={fill}
            transform={`rotate(${-5 + k * 4} 100 80)`}
          />
        ))}
        <path d="M76 46h82" stroke={c.ink} strokeWidth="7" />
      </>
    ),
  },
};

const DEFAULT_COLOURS = [
  [c.sky, c.cobalt, c.sun],
  [c.pink, c.violet, c.white],
  [c.lime, c.teal, c.white],
  [c.sand, c.red, c.sun],
  [c.mint, c.ink, c.orange],
  [c.lilac, c.violet, c.orange],
] as const;

function hash(text: string): number {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return h;
}

function defaultArt(id: string, name: string): Art {
  const n = hash(id);
  const [ground, big, small] = DEFAULT_COLOURS[n % DEFAULT_COLOURS.length]!;
  const x = 60 + (n % 5) * 20;
  return {
    ground,
    shapes: (
      <>
        <circle cx={x} cy="76" r="58" fill={big} />
        <path d={`M${200 - x} 150l30-44 30 44Z`} fill={small} />
        <circle cx={196 - x} cy="24" r="12" fill={small} />
        <text x={x} y="76" className="hand-art__initial" fill={ground}>
          {[...name.trim()][0]?.toUpperCase() ?? "?"}
        </text>
      </>
    ),
  };
}

export interface CardArtProps {
  id: string;
  /** For the default art's initial. */
  name: string;
  className?: string;
  /** The site's own art, by card key. */
  set?: ArtSet;
}

export function CardArt({ id, name, className, set = PUBLIC_ART }: CardArtProps) {
  const art = Object.hasOwn(set, id) ? set[id]! : defaultArt(id, name);
  return (
    <svg
      viewBox="0 0 200 150"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      // The --art-* colours live in this theme, so the art works on any ground (All is on the table).
      data-theme="playing-card"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="200" height="150" fill={art.ground} />
      {art.shapes}
    </svg>
  );
}
