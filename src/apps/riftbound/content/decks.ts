import type { CardInteraction, Deck, DeckVersion, Note, StrategyKey } from "../model";
import { analysis, fromGuide, official } from "./sources";

export const SHEN_V2 = "shen-greg-v2";
export const SHEN_V1 = "shen-greg-v1";

/**
 * Greg's list, read from the deck images in his public guide (updated 2026-11-16).
 * v2 is his "after ban" list; v1 is the list he played at the Orlando Showdown.
 */
export const DECK_VERSIONS: DeckVersion[] = [
  {
    id: SHEN_V2,
    deckId: "shen-greg",
    label: "After the November bans",
    date: "2026-11-16",
    status: "current",
    legend: "Shen, Eye of Twilight",
    champion: "Shen, Leader of the Kinkou Order",
    main: [
      { card: "Astral Heron", qty: 3 },
      { card: "Disciple of Shen", qty: 1 },
      { card: "Fiora, Victorious", qty: 2 },
      { card: "Irelia, Fervent", qty: 2 },
      { card: "Kayle, Justified", qty: 3 },
      { card: "Lonely Poro", qty: 3 },
      { card: "Mournful Witness", qty: 3 },
      { card: "Vilemaw", qty: 1 },
      { card: "Back Off", qty: 2 },
      { card: "Block", qty: 1 },
      { card: "Defy", qty: 3 },
      { card: "Discipline", qty: 3 },
      { card: "Divine Judgment", qty: 1 },
      { card: "Emperor's Divide", qty: 1 },
      { card: "Hidden Blade", qty: 1 },
      { card: "Ki Barrier", qty: 1 },
      { card: "Not So Fast", qty: 1 },
      { card: "Shadow Dash", qty: 3 },
      { card: "Divining Shells", qty: 2 },
      { card: "Guardian Angel", qty: 2 },
    ],
    sideboard: [
      { card: "Akali, Silent", qty: 2 },
      { card: "Tomb-Raider Barbara", qty: 1 },
      { card: "Decree of Focus", qty: 2 },
      { card: "Hush", qty: 1 },
      { card: "Salvage", qty: 2 },
      { card: "Helm of Suppression", qty: 2 },
    ],
    runes: [
      { card: "Calm Rune", qty: 6 },
      { card: "Order Rune", qty: 6 },
    ],
    battlefields: ["Forgotten Monument", "Kinkou Temple", "Risen Altar"],
    provenance: fromGuide(SHEN_V2, "high"),
    changes: [
      "Out: 3 Zhonya's Hourglass (banned on November 23) and 1 Sterak's Gage.",
      "In: 2 Guardian Angel, 1 Block, 1 Emperor's Divide.",
      "Sideboard: 2 Decree of Unity and 1 Not So Fast out; 2 Helm of Suppression and a second Decree of Focus in.",
      "Greg says the Helm of Suppression sideboard slot is still undecided.",
    ],
  },
  {
    id: SHEN_V1,
    deckId: "shen-greg",
    label: "Orlando Showdown (before the bans)",
    date: "2026-11-16",
    status: "superseded",
    legend: "Shen, Eye of Twilight",
    champion: "Shen, Leader of the Kinkou Order",
    main: [
      { card: "Astral Heron", qty: 3 },
      { card: "Disciple of Shen", qty: 1 },
      { card: "Fiora, Victorious", qty: 2 },
      { card: "Irelia, Fervent", qty: 2 },
      { card: "Kayle, Justified", qty: 3 },
      { card: "Lonely Poro", qty: 3 },
      { card: "Mournful Witness", qty: 3 },
      { card: "Vilemaw", qty: 1 },
      { card: "Back Off", qty: 2 },
      { card: "Defy", qty: 3 },
      { card: "Discipline", qty: 3 },
      { card: "Divine Judgment", qty: 1 },
      { card: "Hidden Blade", qty: 1 },
      { card: "Ki Barrier", qty: 1 },
      { card: "Not So Fast", qty: 1 },
      { card: "Shadow Dash", qty: 3 },
      { card: "Divining Shells", qty: 2 },
      { card: "Sterak's Gage", qty: 1 },
      { card: "Zhonya's Hourglass", qty: 3 },
    ],
    sideboard: [
      { card: "Akali, Silent", qty: 2 },
      { card: "Tomb-Raider Barbara", qty: 1 },
      { card: "Decree of Focus", qty: 1 },
      { card: "Decree of Unity", qty: 2 },
      { card: "Hush", qty: 1 },
      { card: "Not So Fast", qty: 1 },
      { card: "Salvage", qty: 2 },
    ],
    runes: [
      { card: "Calm Rune", qty: 6 },
      { card: "Order Rune", qty: 6 },
    ],
    battlefields: ["Forgotten Monument", "Kinkou Temple", "Risen Altar"],
    provenance: fromGuide(SHEN_V1, "high"),
    changes: [
      "Played at the Orlando Showdown (592 players, 4-3, finished 164th). Not legal now: Zhonya's Hourglass is banned.",
    ],
  },
];

export const DECKS: Deck[] = [
  {
    id: "shen-greg",
    name: "Greg-Shen Impact",
    pilot: "Greg (BoyoFPS)",
    legend: "Shen, Eye of Twilight",
    versions: [SHEN_V2, SHEN_V1],
  },
];

const g = fromGuide(SHEN_V2);
const a = analysis(SHEN_V2);

/** The deck's plan in every matchup. Summarised from Greg's guide, or marked as analysis. */
export const SHEN_PLAN: Partial<Record<StrategyKey, Note[]>> = {
  myWin: [
    {
      text: "Astral Heron is the engine: once it sits at a battlefield, your first card each turn makes the next one cheaper.",
      provenance: g,
      cards: ["Astral Heron"],
    },
    {
      text: "Big Shen (your chosen champion) wins back points: when he holds with exactly one other friendly unit there, you score 1 extra point.",
      provenance: official("riot-gallery", SHEN_V2),
      cards: ["Shen, Leader of the Kinkou Order"],
    },
    {
      text: "Kayle is the second win condition, mostly when going second: three empowers make her +6 Might with Deflect 3 and Ganking, and Risen Altar makes each empower cheaper.",
      provenance: g,
      cards: ["Kayle, Justified", "Risen Altar"],
    },
  ],
  battlefield: [
    {
      text: "Game 1 (blind): Kinkou Temple. Units with Tank get +1 Might there, and Shen's legend hands out Tank.",
      provenance: g,
      when: { games: [1] },
      cards: ["Kinkou Temple"],
    },
    {
      text: "Going first: Forgotten Monument. No one scores there before their third turn, so the opponent's turn-2 attack meets your 2-drop plus open runes.",
      provenance: g,
      when: { order: "first", games: [2, 3] },
      cards: ["Forgotten Monument"],
    },
    {
      text: "Going second: Risen Altar, for cheaper Kayle empowers.",
      provenance: g,
      when: { order: "second", games: [2, 3] },
      cards: ["Risen Altar", "Kayle, Justified"],
    },
  ],
  opening: [
    {
      text: "Going first, Fiora, Victorious is the best turn-2 unit; going second, Irelia, Fervent.",
      provenance: g,
      cards: ["Fiora, Victorious", "Irelia, Fervent"],
    },
    {
      text: "Keep Astral Heron: it is the one late-game card you always keep.",
      provenance: g,
      cards: ["Astral Heron"],
    },
  ],
  mulligan: [
    {
      text: "Keep Discipline only alongside a turn-1 or turn-2 unit; otherwise send it back.",
      provenance: g,
      cards: ["Discipline"],
    },
    {
      text: "Send back Divine Judgment from your opening hand every time.",
      provenance: g,
      cards: ["Divine Judgment"],
    },
    {
      text: "Late-game finishers are the first cards to mulligan, Astral Heron excepted.",
      provenance: g,
      cards: ["Astral Heron"],
    },
  ],
  early: [
    {
      text: "Your 2-drops set the tempo. Disciple of Shen wants exactly one other friendly unit beside it (Shield 3) and Tank on hand when it trades.",
      provenance: g,
      cards: ["Disciple of Shen"],
    },
    {
      text: "Mournful Witness empowers when a combat it was in ends: give it Tank or pair it with Shadow Dash so it survives and grows.",
      provenance: g,
      cards: ["Mournful Witness", "Shadow Dash"],
    },
  ],
  mid: [
    {
      text: "Shadow Dash pulls an enemy unit to a battlefield where you have units; with exactly two of yours there, both get +1 Might. Use it to set up a Fiora gank afterwards.",
      provenance: g,
      cards: ["Shadow Dash", "Fiora, Victorious"],
    },
    {
      text: "Divine Judgment resets the board: each player keeps 2 units, 2 gear, 2 runes and 2 cards in hand. Cast it before the opponent reaches 7 to 9 runes.",
      provenance: g,
      cards: ["Divine Judgment"],
    },
  ],
  late: [
    {
      text: "Save the game-winning cards (Divine Judgment, Big Shen, Astral Heron, Back Off, Ki Barrier, Hidden Blade) for the turns they swing; most of them help you reach a Big Shen double-point hold.",
      provenance: g,
      cards: [
        "Divine Judgment",
        "Shen, Leader of the Kinkou Order",
        "Astral Heron",
        "Back Off",
        "Ki Barrier",
        "Hidden Blade",
      ],
    },
    {
      text: "Back Off is best after the opponent has pumped a unit or dropped an ambusher.",
      provenance: g,
      cards: ["Back Off"],
    },
  ],
  mistakes: [
    {
      text: "Don't count on the opponent forgetting your legend's Tank or the Kinkou Temple bonus.",
      provenance: g,
    },
    {
      text: "Don't spend game-winning cards early unless you have to keep pace.",
      provenance: g,
    },
  ],
  tempo: [
    {
      text: "Big Shen invites the opponent to come to you: defend where he holds and make them spend into Shield and Tank.",
      provenance: g,
      cards: ["Shen, Leader of the Kinkou Order"],
    },
  ],
  interactions: [
    {
      text: "Shadow Dash does not choose Irelia, so it doesn't trigger her +1 Might. Discipline and Divining Shells do.",
      provenance: g,
      cards: ["Shadow Dash", "Irelia, Fervent", "Discipline", "Divining Shells"],
    },
    {
      text: "Astral Heron: the guide calls its discount an on-play effect that lets you cast Shadow Dash for free. The current official text has no on-play trigger: the discount applies to your next card after the first card you play each turn, and only while Heron is at a battlefield. Check this in play.",
      provenance: { ...a, confidence: "medium" },
      cards: ["Astral Heron", "Shadow Dash"],
    },
  ],
};

export const SHEN_INTERACTIONS: CardInteraction[] = [
  {
    cards: ["Shen, Eye of Twilight", "Kinkou Temple", "Irelia, Fervent"],
    text: "Legend's Tank on Irelia at Kinkou Temple: +1 for being chosen, +1 from the temple.",
    provenance: g,
  },
  {
    cards: ["Fiora, Victorious", "Discipline", "Divining Shells"],
    text: "Discipline or Divining Shells on a 4-Might Fiora makes her Mighty (6), so she gains Shield: +3 when defending.",
    provenance: g,
  },
  {
    cards: ["Irelia, Fervent", "Discipline", "Divining Shells"],
    text: "Either spell on Irelia gives +3: +2 from the card and +1 because it chose her.",
    provenance: g,
  },
  {
    cards: ["Kayle, Justified", "Risen Altar"],
    text: "Risen Altar makes Kayle's empower cost 1 less while she is there.",
    provenance: official("riot-gallery", SHEN_V2),
  },
];
