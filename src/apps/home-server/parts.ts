/**
 * The whole map, hand-written. This page is public: everything here is safe for
 * anyone to read. Friendly names and plain notes only; no host names, network
 * names, ports, addresses, paths, service or account names, versions, model
 * names or schedules. `parts.test.ts` checks every string for those.
 */

export type ZoneId = "public" | "private" | "inside";

export interface Zone {
  id: ZoneId;
  /** Zone name, as in the legend. */
  name: string;
  /** Short word shown next to each group, so the zone never relies on colour. */
  tag: string;
  /** Who can reach it, in one line. */
  reach: string;
}

export interface Part {
  id: string;
  name: string;
  /** What it does and why, in plain words. */
  note: string;
  /** What it talks to, by part name. */
  reaches?: string[];
  /** Smaller pieces listed under it (Automation). */
  items?: { name: string; note: string }[];
}

export const ZONES: Record<ZoneId, Zone> = {
  public: {
    id: "public",
    name: "Internet / public",
    tag: "Public",
    reach: "Anyone on the internet can reach these.",
  },
  private: {
    id: "private",
    name: "Private network",
    tag: "VPN only",
    reach: "Only Ve's own devices, over a private VPN mesh. Never the internet.",
  },
  inside: {
    id: "inside",
    name: "Inside the server only",
    tag: "Inside only",
    reach: "Nothing outside the server can reach these. Only other parts on the server use them.",
  },
};

export const ZONE_ORDER: ZoneId[] = ["public", "private", "inside"];

/** Out on the internet: static sites on GitHub Pages, and the tunnel's front door. */
export const ON_THE_WEB: Part[] = [
  {
    id: "portfolio",
    name: "Portfolio site",
    note: "Ve's public portfolio, a static site on GitHub Pages. Its contact form is the one part that talks to the home server.",
    reaches: ["Contact-form API"],
  },
  {
    id: "cardlens",
    name: "CardLens",
    note: "A Pokémon card collection app. The app itself is a static site on GitHub Pages; the collection lives with its API on the home server.",
    reaches: ["CardLens API"],
  },
  {
    id: "commons",
    name: "Commons (this site)",
    note: "Ve's home for small apps and utilities. This public half is static on GitHub Pages. NFC tags that open it hand their request to the NFC-tag gateway.",
    reaches: ["NFC-tag gateway"],
  },
  {
    id: "tunnel",
    name: "Secure public tunnel",
    note: "The only way in from the internet. It's encrypted, it opens no doors on the home network itself, and it passes on requests only to the parts marked Public on the server.",
  },
];

export const HOME_SERVER = {
  name: "Home server",
  note: "One Windows PC at home. It runs everything in this box as background services that restart themselves if they stop.",
};

/** On the home server, grouped by who can reach each part. */
export const ON_THE_SERVER: Record<ZoneId, { heading: string; parts: Part[] }> = {
  public: {
    heading: "Reached through the tunnel",
    parts: [
      {
        id: "contact-api",
        name: "Contact-form API",
        note: "Receives messages from the portfolio's contact form and passes them on to Ve.",
      },
      {
        id: "cardlens-api",
        name: "CardLens API",
        note: "Keeps the card collection and answers the CardLens app.",
        reaches: ["Card-recognition engine"],
      },
      {
        id: "nfc-gateway",
        name: "NFC-tag gateway",
        note: "A small, locked-down gateway for Commons. It answers only NFC-tag requests and runs with as few permissions as possible.",
      },
    ],
  },
  private: {
    heading: "Private network",
    parts: [
      {
        id: "commons-private",
        name: "Commons, private half",
        note: "The rest of Commons: Ve's private apps and the API that keeps their data. Reachable only on Ve's private network, never from the internet.",
      },
    ],
  },
  inside: {
    heading: "Inside the server only",
    parts: [
      {
        id: "card-recognition",
        name: "Card-recognition engine",
        note: "Recognises cards for CardLens. It sits beside the CardLens API and can't be reached from outside the server.",
      },
      {
        id: "local-ai",
        name: "Local AI model",
        note: "A small language model running on the server's own processor, so what it reads stays on the server.",
      },
      {
        id: "automation",
        name: "Automation",
        note: "Jobs that keep things safe and moving without Ve having to start them.",
        items: [
          {
            name: "Nightly backups",
            note: "Copy the important data every night, so a bad day can be undone.",
          },
          {
            name: "Innovation loops",
            note: "Daily agents that propose improvements as GitHub issues, and build one only after Ve approves it.",
          },
          {
            name: "Ops hub",
            note: "Watches the health of everything here and how much the automation uses.",
          },
        ],
      },
    ],
  },
};

export const FOOTER = "Simplified on purpose; details are left out for security.";

/** Every human-readable string on the page (the leak test reads these). */
export function allText(): string[] {
  const parts = [...ON_THE_WEB, ...ZONE_ORDER.flatMap((zone) => ON_THE_SERVER[zone].parts)];
  return [
    ...Object.values(ZONES).flatMap((zone) => [zone.name, zone.tag, zone.reach]),
    ...ZONE_ORDER.map((zone) => ON_THE_SERVER[zone].heading),
    HOME_SERVER.name,
    HOME_SERVER.note,
    FOOTER,
    ...parts.flatMap((part) => [
      part.name,
      part.note,
      ...(part.reaches ?? []),
      ...(part.items ?? []).flatMap((item) => [item.name, item.note]),
    ]),
  ];
}
