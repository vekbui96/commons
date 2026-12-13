import type { BanList, FormatVersion } from "../model";
import { FORMAT_ID } from "./sources";

/**
 * Standard Constructed ban list, global circuit, as listed on the official rules hub
 * (last updated 2026-11-23) and built from the four ban announcements.
 */
export const BAN_LIST: BanList = {
  id: "global-2026-11-23",
  name: "Standard Constructed ban list (global circuit)",
  effective: "2026-11-23",
  circuit:
    "Global. Korea and the Traditional Chinese regions apply the November bans once Radiance releases there.",
  cards: [
    "Called Shot",
    "Draven, Vanquisher",
    "Fight or Flight",
    "Scrapheap",
    "Stealthy Pursuer",
    "Ekko, Recurrent",
    "Stacked Deck",
    "Riven, Broken Blade",
    "Zhonya's Hourglass",
    "Stellacorn Herder",
    "Nocturne, Horrifying",
    "Rhasa the Sunderer",
    "Brynhir Thundersong",
    "Dazzling Aurora",
    "Baited Hook",
  ],
  battlefields: [
    "The Dreaming Tree",
    "Obelisk of Power",
    "Reaver's Row",
    "The Arena's Greatest",
    "Aspirant's Climb",
    "Emperor's Dais",
    "Star Spring",
  ],
  twoVsTwoOnly: ["Master Yi, Wuju Bladesman"],
  history: [
    {
      date: "2026-03-31",
      sourceId: "riot-bans-2026-03",
      added: [
        "Called Shot",
        "Draven, Vanquisher",
        "Fight or Flight",
        "Scrapheap",
        "The Dreaming Tree",
        "Obelisk of Power",
        "Reaver's Row",
      ],
    },
    {
      date: "2026-07-24",
      sourceId: "riot-bans-2026-07",
      added: ["Stealthy Pursuer", "The Arena's Greatest", "Aspirant's Climb"],
    },
    { date: "2026-09-18", sourceId: "riot-bans-2026-09", added: ["Ekko, Recurrent", "Stacked Deck"] },
    {
      date: "2026-11-23",
      sourceId: "riot-bans-2026-11",
      added: [
        "Riven, Broken Blade",
        "Zhonya's Hourglass",
        "Stellacorn Herder",
        "Nocturne, Horrifying",
        "Rhasa the Sunderer",
        "Brynhir Thundersong",
        "Dazzling Aurora",
        "Baited Hook",
        "Emperor's Dais",
        "Star Spring",
      ],
    },
  ],
  notes: [
    "Since November 23 each competitive circuit can have its own ban list. Check your event's circuit.",
    "Master Yi, Wuju Bladesman is banned in 2v2 only.",
    'The rules hub lists "Dreaming Tree"; the card\'s name is The Dreaming Tree.',
  ],
};

export const FORMAT: FormatVersion = {
  id: FORMAT_ID,
  name: "Standard Constructed",
  effective: "2026-11-23",
  sets: ["OGN", "SFD", "UNL", "VEN", "RAD"],
  banListId: BAN_LIST.id,
  rules: {
    mainDeckMin: 40,
    copyLimit: 3,
    signatureLimit: 3,
    runeDeck: 12,
    battlefields: 3,
    sideboardMax: 10,
    sourceIds: ["riot-rules-hub", "riot-rules-2026-07"],
  },
  notes: [
    "Main deck exactly 40 cards in competition, counting the chosen champion.",
    "Up to 3 copies of a name, counted across main deck and sideboard together.",
    "At most 3 signature cards in total, all with your legend's champion tag.",
    "Sideboard: 10 cards or fewer, swapped 1 for 1 between games, never in game 1.",
    "Runes, legend and battlefields can't change after registration; the chosen champion can.",
  ],
};

export const SET_NAMES: Record<string, string> = {
  OGN: "Origins",
  OGS: "Origins: Proving Grounds",
  SFD: "Spiritforged",
  UNL: "Unleashed",
  VEN: "Vendetta",
  RAD: "Radiance",
};
