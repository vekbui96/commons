import { c, PUBLIC_ART, type ArtSet } from "../cards/art";

/** Every card's art on the private site: the public apps' (../cards/art.tsx) and its own. */
export const ART: ArtSet = {
  ...PUBLIC_ART,
  todo: {
    ground: c.lime,
    shapes: (
      <>
        <path d="M-10 30h72M-10 66h58M-10 102h66" stroke={c.teal} strokeWidth="9" />
        <g transform="rotate(-9 118 82)">
          <rect x="70" y="34" width="96" height="96" rx="10" fill={c.white} stroke={c.ink} strokeWidth="13" />
        </g>
        <path d="m86 76 30 34 62-90" fill="none" stroke={c.red} strokeWidth="20" />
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
