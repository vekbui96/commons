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
  /** Smaller pieces listed under it (Background jobs). */
  items?: { name: string; note: string }[];
}

export const ZONES: Record<ZoneId, Zone> = {
  public: {
    id: "public",
    name: "Public front doors",
    tag: "Public",
    reach:
      "Anyone on the internet can reach these. Each is a narrow front door that does one job, so as little as possible faces the internet.",
  },
  private: {
    id: "private",
    name: "My devices only",
    tag: "VPN only",
    reach:
      "Only my own devices, over an encrypted private network. Admin and private tools live here, so admin is never public.",
  },
  inside: {
    id: "inside",
    name: "The server itself",
    tag: "Inside only",
    reach:
      "Nothing outside the server can reach these. Background work and data live here, so the data stays home and never faces the internet.",
  },
};

export const ZONE_ORDER: ZoneId[] = ["public", "private", "inside"];

/** Out on the internet, by kind: static pages on a public host, and the tunnel's front door. */
export const ON_THE_WEB: Part[] = [
  {
    id: "websites",
    name: "Public websites",
    note: "Sites anyone can visit, including this one. They're static pages on a public host; when one needs something (like a contact form), it calls a small API on the home server.",
    reaches: ["Small public APIs"],
  },
  {
    id: "apps",
    name: "Apps for friends and customers",
    note: "Apps I build for people I know and for clients. The app runs in the browser from a public host; the data stays on the home server behind its own small API.",
    reaches: ["Small public APIs"],
  },
  {
    id: "tunnel",
    name: "Secure public tunnel",
    note: "The only way in from the internet. It's encrypted, it opens no doors on my home network, and it passes requests only to the parts marked Public on the server.",
  },
];

export const HOME_SERVER = {
  name: "Home server",
  note: "One PC in my home. It runs everything in this box as background services that restart themselves if they stop.",
};

/** On the home server, grouped by who can reach each part. Kinds of things, never named ones. */
export const ON_THE_SERVER: Record<ZoneId, { heading: string; parts: Part[] }> = {
  public: {
    heading: "Public front doors",
    parts: [
      {
        id: "public-apis",
        name: "Small public APIs",
        note: "Each public-facing app gets its own narrow API, reachable through the secure tunnel, that only does that app's job and runs with as few permissions as it needs.",
        reaches: ["Local data storage", "Background helpers"],
      },
    ],
  },
  private: {
    heading: "My devices only",
    parts: [
      {
        id: "private-tools",
        name: "Private tools",
        note: "Admin tools, dashboards and my private apps. Only reachable from my own devices, never from the internet.",
      },
    ],
  },
  inside: {
    heading: "The server itself",
    parts: [
      {
        id: "storage",
        name: "Local data storage",
        note: "Where the apps keep their data. Only parts on the server read or write it; nothing on the internet touches it directly.",
      },
      {
        id: "helpers",
        name: "Background helpers",
        note: "Heavier work an app hands off, done on the server's own processor, so what they read stays home.",
      },
      {
        id: "jobs",
        name: "Background jobs",
        note: "Work that keeps things safe and moving without me having to start it.",
        items: [
          {
            name: "Scheduled backups",
            note: "Copy the important data regularly, so a bad day can be undone.",
          },
          {
            name: "Health checks",
            note: "Watch that everything is running and tell me if something stops.",
          },
          {
            name: "Improvement agents",
            note: "Propose changes for me to review, and build one only after I approve it.",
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
