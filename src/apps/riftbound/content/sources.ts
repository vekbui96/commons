import type { Provenance, Source } from "../model";

/** Every source the app cites. Links are public pages; guide text is never copied, only summarised. */
export const SOURCES: Source[] = [
  {
    id: "riot-gallery",
    title: "Riftbound card gallery",
    url: "https://playriftbound.com/en-us/card-gallery/",
    type: "official",
    publisher: "Riot Games",
    note: "Card names, stats, ability text and images. Snapshot refreshed by hand; images load from Riot's servers.",
  },
  {
    id: "riot-bans-2026-03",
    title: "Announcing Riftbound's first bans",
    url: "https://playriftbound.com/en-us/news/announcements/announcing-riftbounds-first-bans/",
    type: "official",
    publisher: "Riot Games",
    published: "2026-03-31",
  },
  {
    id: "riot-bans-2026-07",
    title: "July ban list updates",
    url: "https://playriftbound.com/en-us/news/announcements/july-ban-list-updates/",
    type: "official",
    publisher: "Riot Games",
    published: "2026-07-24",
  },
  {
    id: "riot-bans-2026-09",
    title: "September ban list updates",
    url: "https://playriftbound.com/en-us/news/announcements/september-ban-list-updates-effective-september-18-2026/",
    type: "official",
    publisher: "Riot Games",
    published: "2026-09-18",
  },
  {
    id: "riot-bans-2026-11",
    title: "Radiance ban list updates",
    url: "https://playriftbound.com/en-us/news/announcements/radiance-ban-list-updates-effective-november-23-2026/",
    type: "official",
    publisher: "Riot Games",
    published: "2026-11-23",
  },
  {
    id: "riot-rules-2026-07",
    title: "July 2026 tournament rules update",
    url: "https://playriftbound.com/en-us/news/announcements/july-2026-tournament-rules-update-changelog/",
    type: "official",
    publisher: "Riot Games",
    published: "2026-07-24",
    note: "Sideboards are 10 cards or fewer.",
  },
  {
    id: "riot-rules-hub",
    title: "Riftbound rules hub",
    url: "https://riftbound.leagueoflegends.com/en-us/rules-hub",
    type: "official",
    publisher: "Riot Games",
    note: "Deck building: 40-card main deck including the chosen champion, 3 copies per name, 3 signature cards in total, 12 runes, 3 battlefields.",
  },
  {
    id: "greg-guide",
    title: "Greg-Shen Impact (The Best of Shens)",
    url: "https://metafy.gg/guides/view/greg-shen-impact-the-best-of-shens-IlmqAWhGyoY",
    type: "creator-guide",
    publisher: "Greg (BoyoFPS)",
    published: "2026-11-16",
    note: "Free guide. Deck lists before and after the November bans, battlefield choices and a sideboard guide written for the pre-ban list. Read it there; this app only summarises.",
  },
  {
    id: "greg-youtube",
    title: "BoyoFPS on YouTube",
    url: "https://www.youtube.com/@BoyoFPS",
    type: "creator-guide",
    publisher: "Greg (BoyoFPS)",
  },
  {
    id: "rbzone-postban",
    title: "Post-ban tier list (Showdown Manila and Budapest)",
    url: "https://riftbound.zone/en/riftbound-tier-list-post-ban/",
    type: "tournament-data",
    publisher: "Riftbound Zone (data from TopDeck.gg)",
    published: "2026-11-30",
    note: "1,058 players, 1,032 deck lists. Match-win rates are against the whole field, not against Shen.",
  },
  {
    id: "analysis",
    title: "Independent analysis of the official card text",
    url: "https://playriftbound.com/en-us/card-gallery/",
    type: "ai-analysis",
    publisher: "This app",
    note: "Reasoned from the official card text, not from games played. Treat as a starting point and test it.",
  },
];

export const SOURCE_BY_ID = new Map(SOURCES.map((s) => [s.id, s]));

export const FORMAT_ID = "standard-2026-11-23";
export const VERIFIED_ON = "2026-12-13";

/** Provenance helpers, so content files stay short and consistent. */
export const official = (sourceId: string, deckVersion?: string): Provenance => ({
  sourceId,
  lastVerified: VERIFIED_ON,
  format: FORMAT_ID,
  deckVersion,
  confidence: "high",
  status: "verified-official",
});

export const fromGuide = (
  deckVersion?: string,
  confidence: Provenance["confidence"] = "medium",
): Provenance => ({
  sourceId: "greg-guide",
  lastVerified: VERIFIED_ON,
  format: FORMAT_ID,
  deckVersion,
  confidence,
  status: "creator-guide",
});

export const analysis = (deckVersion?: string): Provenance => ({
  sourceId: "analysis",
  lastVerified: VERIFIED_ON,
  format: FORMAT_ID,
  deckVersion,
  confidence: "low",
  status: "ai-analysis",
});

export const tournament = (sourceId: string): Provenance => ({
  sourceId,
  lastVerified: VERIFIED_ON,
  format: FORMAT_ID,
  confidence: "medium",
  status: "community",
});
