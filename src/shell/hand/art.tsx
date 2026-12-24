import type { ReactElement } from "react";

/**
 * Card art: flat shapes in the playing-card theme's illustration colours (--art-*). Decoration only
 * (hidden from screen readers). An app without its own gets the default art: its initial on shapes
 * picked by its id, so it is always the same card.
 */
const c = {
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

interface Art {
  ground: string;
  shapes: ReactElement;
}

const ART: Readonly<Record<string, Art>> = {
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
  "3d-studio": {
    ground: c.orange,
    shapes: (
      <>
        <path d="M100 22 166 118 100 140 34 118Z" fill={c.ink} />
        <path d="M100 22V140L34 118Z" fill={c.sand} />
        {[56, 76, 96, 116].map((y) => (
          <path
            key={y}
            d={`M${100 - (y - 22) * 0.68} ${y}h${(y - 22) * 0.68}`}
            stroke={c.ink}
            strokeWidth="4"
          />
        ))}
        <path d="M88 0h24v10l-12 12-12-12Z" fill={c.white} />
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
  "component-library": {
    ground: c.teal,
    shapes: (
      <>
        <rect x="22" y="70" width="60" height="60" fill={c.ink} />
        <circle cx="122" cy="100" r="30" fill={c.sun} />
        <path d="M52 14 86 64H18Z" fill={c.white} />
        <rect x="100" y="18" width="78" height="38" rx="19" fill={c.ink} />
        <circle cx="158" cy="37" r="13" fill={c.sun} />
        <path d="M160 72h28v58h-28Z" fill={c.white} />
      </>
    ),
  },
  "tab-ops": {
    ground: c.red,
    shapes: (
      <>
        <path
          d="M-4 84h46l18-52 34 92 26-66 12 26h72"
          fill="none"
          stroke={c.ink}
          strokeWidth="13"
          strokeLinejoin="round"
        />
        <circle cx="104" cy="32" r="15" fill={c.white} />
        <circle cx="160" cy="124" r="11" fill={c.sand} />
      </>
    ),
  },
  "loops-queue": {
    ground: c.ink,
    shapes: (
      <>
        <circle cx="76" cy="75" r="42" fill="none" stroke={c.mint} strokeWidth="16" />
        <circle cx="126" cy="75" r="42" fill="none" stroke={c.pink} strokeWidth="16" />
        <path d="M76 33a42 42 0 0 1 36 21" fill="none" stroke={c.mint} strokeWidth="16" />
      </>
    ),
  },
  nexus: {
    ground: c.sky,
    shapes: (
      <>
        <rect x="40" y="26" width="120" height="104" rx="26" fill={c.ink} />
        <rect x="66" y="58" width="16" height="30" rx="8" fill={c.white} />
        <rect x="118" y="58" width="16" height="30" rx="8" fill={c.white} />
        <path d="M84 102q16 14 32 0" fill="none" stroke={c.orange} strokeWidth="7" strokeLinecap="round" />
        <path d="M100 26V12" stroke={c.ink} strokeWidth="6" />
        <circle cx="100" cy="10" r="8" fill={c.orange} />
      </>
    ),
  },
  plans: {
    ground: c.pink,
    shapes: (
      <>
        <path d="M20 30 72 14v106L20 136ZM128 32l52-18v106l-52 18Z" fill={c.white} />
        <path d="M72 14l56 18v106L72 120Z" fill={c.lilac} />
        <path
          d="M36 112q28-44 52-20t70-46"
          fill="none"
          stroke={c.ink}
          strokeWidth="6"
          strokeDasharray="12 9"
        />
        <path d="m148 34 20 22m0-22-20 22" stroke={c.cobalt} strokeWidth="8" />
      </>
    ),
  },
  "tab-consulting": {
    ground: c.teal,
    shapes: (
      <>
        <path d="M74 46V28q0-10 10-10h32q10 0 10 10v18" fill="none" stroke={c.ink} strokeWidth="11" />
        <rect x="28" y="44" width="144" height="88" rx="10" fill={c.sand} />
        <path d="M28 82h144" stroke={c.ink} strokeWidth="9" />
        <rect x="86" y="70" width="28" height="26" rx="4" fill={c.orange} />
      </>
    ),
  },
  "server-map": {
    ground: c.cobalt,
    shapes: (
      <>
        <path d="M42 40h62v36h56M104 76v44H50" fill="none" stroke={c.lime} strokeWidth="7" />
        <rect x="22" y="22" width="38" height="36" fill={c.orange} />
        <circle cx="104" cy="76" r="20" fill={c.lime} />
        <circle cx="162" cy="76" r="15" fill={c.white} />
        <rect x="32" y="104" width="34" height="32" fill={c.white} />
      </>
    ),
  },
  "tab-nfc": {
    ground: c.lime,
    shapes: (
      <>
        <rect x="24" y="34" width="70" height="82" rx="14" fill={c.ink} />
        <circle cx="59" cy="75" r="16" fill={c.lime} />
        {[0, 1, 2].map((k) => (
          <path
            key={k}
            d={`M${112 + k * 24} ${52 - k * 14}q${22 + k * 6} ${23 + k * 14} 0 ${46 + k * 28}`}
            fill="none"
            stroke={c.violet}
            strokeWidth="11"
            strokeLinecap="round"
          />
        ))}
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
  "tab-profiles": {
    ground: c.lilac,
    shapes: (
      <>
        <circle cx="66" cy="56" r="24" fill={c.violet} />
        <path d="M22 150q0-58 44-58t44 58Z" fill={c.violet} />
        <circle cx="132" cy="66" r="24" fill={c.orange} />
        <path d="M88 160q0-58 44-58t44 58Z" fill={c.orange} />
      </>
    ),
  },
  home: {
    ground: c.mint,
    shapes: (
      <>
        <path d="M70 20h60l26 62H44Z" fill={c.sun} />
        <path d="M100 82v44" stroke={c.ink} strokeWidth="10" />
        <path d="M64 132h72" stroke={c.ink} strokeWidth="14" strokeLinecap="round" />
      </>
    ),
  },
  "private-check": {
    ground: c.sand,
    shapes: (
      <>
        <path d="M70 70V48a30 30 0 0 1 60 0v22" fill="none" stroke={c.ink} strokeWidth="13" />
        <rect x="50" y="66" width="100" height="70" rx="8" fill={c.cobalt} />
        <path d="m78 100 16 16 30-32" fill="none" stroke={c.white} strokeWidth="11" />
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

/** Whether this card has art of its own (else the default). */
export function hasOwnArt(id: string): boolean {
  return Object.hasOwn(ART, id);
}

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
}

export function CardArt({ id, name, className }: CardArtProps) {
  const art = hasOwnArt(id) ? ART[id]! : defaultArt(id, name);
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
