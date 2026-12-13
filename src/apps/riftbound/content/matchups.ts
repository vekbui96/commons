import type { Matchup, SideboardPlan, Swap, ThreatNote } from "../model";
import { SHEN_V1, SHEN_V2 } from "./decks";
import { analysis, fromGuide } from "./sources";

/**
 * Matchup content for the Shen deck. Only what a source supports: Greg's guide
 * (summarised, its sideboard guide was written for the pre-ban list v1), or
 * analysis of the official card text, labelled as such. Legends with no entry
 * still render, from the card data alone, with "no data yet" states.
 */

const g1 = fromGuide(SHEN_V1);
const g2 = fromGuide(SHEN_V2);
const a = analysis(SHEN_V2);

const s = (card: string, qty: number, reason?: string): Swap => ({ card, qty, reason });

const TWO_DROP_NOTE =
  'The guide says "a two-drop"; Lonely Poro is filled in. Swap it for Mournful Witness or Disciple of Shen if you prefer.';

/**
 * Creator plan for v1, as written, and the v2 version: "same" when every card is
 * still in the post-ban list (still Greg's plan), "adapted" when swaps were dropped.
 */
function plans(
  id: string,
  v1: Omit<SideboardPlan, "id" | "deckVersion" | "provenance" | "alternatives" | "notes"> & {
    notes?: string[];
  },
  v2: Omit<SideboardPlan, "id" | "deckVersion" | "provenance" | "alternatives" | "notes"> & {
    notes: string[];
    alternatives?: SideboardPlan["alternatives"];
  },
  v2Kind: "same" | "adapted" = "adapted",
): SideboardPlan[] {
  return [
    {
      id: `${id}-v2`,
      deckVersion: SHEN_V2,
      ...v2,
      alternatives: v2.alternatives ?? [],
      provenance: v2Kind === "same" ? g2 : { ...a, confidence: "medium" },
    },
    {
      id: `${id}-v1`,
      deckVersion: SHEN_V1,
      ...v1,
      notes: v1.notes ?? [],
      alternatives: [],
      provenance: g1,
    },
  ];
}

const t = (
  card: string,
  level: ThreatNote["level"],
  priority: ThreatNote["priority"],
  why: string,
  playAround: string,
): ThreatNote => ({
  card,
  level,
  priority,
  why,
  playAround,
  provenance: a,
});

/** Cards Greg names as the reason to keep Not So Fast against Calm/Chaos and Order/Chaos decks. */
const gregChaos = (): ThreatNote[] => [
  {
    card: "Rebuke",
    level: "high",
    priority: "answer-if-cheap",
    why: "Returns one of your units at a battlefield to hand: it undoes a Kayle you empowered or a Big Shen hold.",
    playAround:
      "Not So Fast counters it when it targets your unit. Greg names it as Not So Fast's main target.",
    provenance: g2,
  },
  {
    card: "Switcheroo",
    level: "high",
    priority: "answer-if-cheap",
    why: "Hidden. Swaps the Mights of two units at the same battlefield: your big defender becomes small mid-fight.",
    playAround: "Not So Fast counters it. Expect it when they leave a hidden card and 2 power open.",
    provenance: g2,
  },
];

const ADAPTED =
  "Adapted from Greg's pre-ban sideboard guide: swaps whose cards left the post-ban list are dropped, keeping his order. Not tested in games.";

export const MATCHUPS: Matchup[] = [
  {
    id: "shen-vs-kennen",
    myDeck: "shen-greg",
    enemyLegend: "Kennen, Heart of the Tempest",
    difficulty: { level: "unknown" },
    summary: [],
    caveats: [
      "Greg's Kennen plan relied on Decree of Unity and a sideboard Not So Fast; neither is in the post-ban sideboard.",
      "Pre-ban Kennen lists ran Nocturne, Horrifying and Rhasa the Sunderer, both banned on November 23.",
    ],
    strategy: {
      playstyle: [
        {
          text: "Order and Chaos spells. The legend empowers whenever Kennen plays a card from anywhere but hand (Flow, trash, top of deck), then hands out Assault 2.",
          provenance: a,
          cards: ["Kennen, Heart of the Tempest", "Lightning Rush"],
        },
      ],
      mid: [
        {
          text: "Divine Judgment is in the main deck partly for Kennen: it strips the cards and runes Kennen builds up for its big turns.",
          provenance: g2,
          cards: ["Divine Judgment"],
        },
      ],
    },
    threats: [
      t(
        "Kennen, Keeper of Balance",
        "high",
        "remove",
        "Hidden, so it can appear at instant speed. It can stun one of your units when played or when it attacks, and grows +2 while a stunned enemy is there. A stunned Tank or Shield unit deals no combat damage.",
        "Keep a second unit at a contested battlefield so one stun doesn't decide the fight. Hidden Blade kills it at a battlefield.",
      ),
      t(
        "Kennen, Storm of Shuriken",
        "medium",
        "answer-if-cheap",
        "Burn 2 on play, and when it conquers it gives a spell in Kennen's trash Flow, so spells come back.",
        "Defend the battlefield it attacks so it doesn't conquer.",
      ),
      t(
        "Lightning Rush",
        "low",
        "ignore",
        "Cheap card selection that fills the trash and can be cast again with Flow, empowering the legend.",
        "Not worth a counter by itself.",
      ),
      ...gregChaos(),
    ],
    sideboard: plans(
      "kennen",
      {
        label: "Greg's Kennen plan (pre-ban list)",
        order: "any",
        ins: [s("Decree of Unity", 2), s("Not So Fast", 1)],
        outs: [s("Hidden Blade", 1), s("Vilemaw", 1), s("Divine Judgment", 1)],
      },
      {
        label: "Kennen, post-ban list",
        order: "any",
        ins: [],
        outs: [],
        notes: [
          "No change: every card Greg brought in against Kennen has left the post-ban sideboard.",
          "Ask Greg, or test, whether Hush or Helm of Suppression should come in here.",
        ],
      },
    ),
    interactions: [],
  },
  {
    id: "shen-vs-kaisa",
    myDeck: "shen-greg",
    enemyLegend: "Kai'Sa, Daughter of the Void",
    difficulty: { level: "unknown" },
    summary: [],
    caveats: ["Pre-ban Kai'Sa lists ran Brynhir Thundersong, banned on November 23."],
    strategy: {
      playstyle: [
        {
          text: "Fury and Mind spells. The legend adds 1 power for spells at reaction speed, so expect tricks and removal on your turn too.",
          provenance: a,
          cards: ["Kai'Sa, Daughter of the Void"],
        },
      ],
      interactions: [
        {
          text: "Decree of Focus answers Fury: +4 Might to your unit in combat with a Fury unit, or chosen by a Fury spell.",
          provenance: a,
          cards: ["Decree of Focus"],
        },
      ],
    },
    threats: [
      t(
        "Icathian Rain, Kai'Sa",
        "critical",
        "remove",
        "Six times 2 damage, split as Kai'Sa likes: it wipes a board of small units. It costs 7 energy and 3 power.",
        "Don't overcommit small units before Kai'Sa reaches 7 energy. Hush counters it (power cost 2 or more); Defy can't.",
      ),
      t(
        "Kai'Sa, Evolutionary",
        "high",
        "remove",
        "Ganking, and when it conquers Kai'Sa replays a spell from the trash without its energy cost.",
        "Hold a defender at each battlefield it can gank to.",
      ),
      t(
        "Kai'Sa, Rebel",
        "medium",
        "answer-if-cheap",
        "In a showdown it gives every Kai'Sa spell Reaction, so combat tricks come at any time.",
        "Fight it where you have Shield or Tank so tricks don't swing the result.",
      ),
      t(
        "Kai'Sa, Survivor",
        "medium",
        "answer-if-cheap",
        "Accelerate, and draws a card each time it conquers.",
        "Block early conquers with 2-drops.",
      ),
    ],
    sideboard: plans(
      "kaisa",
      {
        label: "Greg's Kai'Sa plan (pre-ban list)",
        order: "any",
        ins: [s("Hush", 1), s("Akali, Silent", 2), s("Decree of Focus", 1)],
        outs: [s("Fiora, Victorious", 2), s("Vilemaw", 1), s("Sterak's Gage", 1)],
      },
      {
        label: "Kai'Sa, post-ban list",
        order: "any",
        ins: [s("Hush", 1), s("Akali, Silent", 2)],
        outs: [s("Fiora, Victorious", 2), s("Vilemaw", 1)],
        notes: [
          ADAPTED,
          "Sterak's Gage left the main deck, so one swap is dropped: Decree of Focus stays in the sideboard.",
        ],
        alternatives: [
          {
            text: "Also bring in Decree of Focus for a 1-for-1 of your choice.",
            ins: [s("Decree of Focus", 1)],
            outs: [],
          },
        ],
      },
    ),
    interactions: [],
  },
  {
    id: "shen-vs-akali",
    myDeck: "shen-greg",
    enemyLegend: "Akali, Rogue Assassin",
    difficulty: { level: "unknown" },
    summary: [],
    caveats: [],
    strategy: {
      mid: [
        {
          text: "Divine Judgment is in the main deck partly for Akali: it takes away the cards she has been building up.",
          provenance: g2,
          cards: ["Divine Judgment"],
        },
      ],
    },
    threats: [
      t(
        "Akali, Deadly Weapon",
        "high",
        "remove",
        "Each time she moves she deals 1 (2 when empowered) to a unit where she went or left, which picks off Shen's 2-drops.",
        "Keep 2-drops above 2 Might with Tank or Shield, and trade with her before she empowers.",
      ),
      t(
        "Shuriken Flip",
        "medium",
        "answer-if-cheap",
        "Deals 2 to a unit and moves a friendly unit, and comes back with Flow.",
        "Defy counters it (1 energy, 1 power).",
      ),
      t(
        "Akali, Brash",
        "medium",
        "answer-if-cheap",
        "Moving twice in a turn gives her extra energy and power and an extra card.",
        "Fights at the battlefield she must move to.",
      ),
    ],
    sideboard: plans(
      "akali",
      {
        label: "Greg's Akali plan (pre-ban list)",
        order: "any",
        ins: [s("Decree of Focus", 1), s("Salvage", 2), s("Akali, Silent", 2)],
        outs: [s("Fiora, Victorious", 2), s("Lonely Poro", 1), s("Back Off", 1), s("Divine Judgment", 1)],
        notes: [
          "Going first, take out Kayle instead of the two-drop.",
          TWO_DROP_NOTE,
          "Flex: you can cut Divine Judgment for Kayle or a two-drop instead.",
        ],
      },
      {
        label: "Akali, post-ban list, going second",
        order: "second",
        ins: [s("Decree of Focus", 1), s("Salvage", 2), s("Akali, Silent", 2)],
        outs: [
          s("Fiora, Victorious", 2),
          s("Lonely Poro", 1, "a two-drop"),
          s("Back Off", 1),
          s("Divine Judgment", 1),
        ],
        notes: ["Every card in Greg's Akali plan is still in the post-ban list.", TWO_DROP_NOTE],
        alternatives: [
          {
            text: "Greg's flex: keep Divine Judgment and cut Kayle instead.",
            ins: [],
            outs: [s("Kayle, Justified", 1)],
            restore: [s("Divine Judgment", 1)],
          },
        ],
      },
      "same",
    ).concat([
      {
        id: "akali-v2-first",
        deckVersion: SHEN_V2,
        label: "Akali, post-ban list, going first",
        order: "first",
        ins: [s("Decree of Focus", 1), s("Salvage", 2), s("Akali, Silent", 2)],
        outs: [
          s("Fiora, Victorious", 2),
          s("Kayle, Justified", 1),
          s("Back Off", 1),
          s("Divine Judgment", 1),
        ],
        alternatives: [],
        provenance: g2,
        notes: ["Greg's going-first version: Kayle out instead of a two-drop."],
      },
    ]),
    interactions: [],
  },
  {
    id: "shen-vs-rengar",
    myDeck: "shen-greg",
    enemyLegend: "Rengar, Pridestalker",
    difficulty: { level: "unknown" },
    summary: [],
    caveats: [],
    strategy: {
      interactions: [
        {
          text: "Divine Judgment stops an ambushing Rengar; Hidden Blade is a strong early answer to an ambush, and can score you a point on their turn.",
          provenance: g2,
          cards: ["Divine Judgment", "Hidden Blade"],
        },
      ],
    },
    threats: [
      t(
        "Rengar, Trophy Hunter",
        "high",
        "remove",
        "Ambush: 6 Might that can be played straight into a battlefield with enemy units, mid-combat.",
        "Assume a Body player with 5 energy and 1 power open can ambush. Hidden Blade or Back Off answer it.",
      ),
      t(
        "Rengar, Unseen",
        "high",
        "remove",
        "Accelerate, Assault 2, Deflect and Ganking: it attacks the turn it lands and can switch battlefields.",
        "Deflect makes your spells on it cost 1 more power.",
      ),
      t(
        "Thrill of the Hunt",
        "medium",
        "answer-if-cheap",
        "A Reaction that replays one of their units onto any battlefield for free.",
        "Defy counters it (2 energy, 1 power).",
      ),
      t(
        "Rengar, Pouncing",
        "medium",
        "answer-if-cheap",
        "Reaction and Assault 2: it can join a battlefield they are attacking.",
        "Keep combat-math margin when they attack with power open.",
      ),
    ],
    sideboard: plans(
      "rengar",
      {
        label: "Greg's Rengar plan (pre-ban list)",
        order: "any",
        ins: [s("Decree of Focus", 1)],
        outs: [s("Divine Judgment", 1)],
      },
      {
        label: "Rengar, post-ban list",
        order: "any",
        ins: [s("Decree of Focus", 1)],
        outs: [s("Divine Judgment", 1)],
        notes: ["Unchanged from Greg's plan: both cards are still in the post-ban list."],
      },
      "same",
    ),
    interactions: [],
  },
  {
    id: "shen-vs-mordekaiser",
    myDeck: "shen-greg",
    enemyLegend: "Mordekaiser, Iron Revenant",
    difficulty: { level: "unknown" },
    summary: [],
    caveats: [],
    strategy: {
      mid: [
        {
          text: "Divine Judgment strips Mordekaiser's hand and runes before its big plays.",
          provenance: g2,
          cards: ["Divine Judgment"],
        },
      ],
    },
    threats: [
      t(
        "Mordekaiser, Dominating",
        "critical",
        "remove",
        "8 Might; when played and each time it attacks, a discard kills one of your units or gear.",
        "Spread value so one kill doesn't lose the board. Back Off stuns it for a turn.",
      ),
      t(
        "Mordekaiser, Twice Slain",
        "high",
        "remove",
        "Accelerate and Assault 3, and once a turn it survives death by killing another of their units.",
        "Make them spend a unit to save it; Hidden Blade alone may not stick.",
      ),
      t(
        "Realm of Death",
        "medium",
        "answer-if-cheap",
        "-2 Might to your unit and +2 to theirs, then they fight: removal at 2 energy.",
        "Defy counters it; Not So Fast does too, since it chooses your unit.",
      ),
    ],
    sideboard: plans(
      "mordekaiser",
      {
        label: "Greg's Mordekaiser plan (pre-ban list)",
        order: "any",
        ins: [s("Decree of Focus", 1), s("Akali, Silent", 2)],
        outs: [s("Fiora, Victorious", 2), s("Hidden Blade", 1)],
      },
      {
        label: "Mordekaiser, post-ban list",
        order: "any",
        ins: [s("Decree of Focus", 1), s("Akali, Silent", 2)],
        outs: [s("Fiora, Victorious", 2), s("Hidden Blade", 1)],
        notes: ["Unchanged from Greg's plan: every card is still in the post-ban list."],
      },
      "same",
    ),
    interactions: [],
  },
  {
    id: "shen-vs-riven",
    myDeck: "shen-greg",
    enemyLegend: "Riven, The Exile",
    difficulty: { level: "unknown" },
    summary: [],
    caveats: [
      "Greg wrote this plan for pre-ban Riven. Riven, Broken Blade was banned on November 23, so current Riven lists differ.",
    ],
    strategy: {
      mid: [
        {
          text: "Divine Judgment strips Riven's hand and the runes saved for big turns.",
          provenance: g2,
          cards: ["Divine Judgment"],
        },
      ],
    },
    threats: [
      t(
        "Blade of the Exile",
        "high",
        "remove",
        "Equipment with Ganking that can be equipped by exhausting a unit; Riven's legend readies units played to her battlefields.",
        "Salvage or Tomb-Raider Barbara can kill gear.",
      ),
      t(
        "Riven, Shattered",
        "high",
        "remove",
        "Weaponmaster, and each attack deals 2 per attached Equipment to one of your units.",
        "Kill the Equipment or the carrier before the attack.",
      ),
      t(
        "Riven, Deserter",
        "medium",
        "answer-if-cheap",
        "Grows as their other units exhaust, and readies a unit once a turn.",
        "Expect an extra attacker the turn they exhaust units.",
      ),
      ...gregChaos(),
    ],
    sideboard: plans(
      "riven",
      {
        label: "Greg's Riven plan (pre-ban list)",
        order: "any",
        ins: [s("Salvage", 2), s("Tomb-Raider Barbara", 1), s("Not So Fast", 1)],
        outs: [s("Vilemaw", 1), s("Fiora, Victorious", 1), s("Lonely Poro", 1), s("Ki Barrier", 1)],
        notes: ["Going first, take out Irelia instead of the two-drop.", TWO_DROP_NOTE],
      },
      {
        label: "Riven, post-ban list",
        order: "any",
        ins: [s("Salvage", 2), s("Tomb-Raider Barbara", 1)],
        outs: [
          s("Vilemaw", 1),
          s("Fiora, Victorious", 1),
          s("Lonely Poro", 1, "a two-drop (Irelia instead when going first)"),
        ],
        notes: [ADAPTED, "Not So Fast is no longer in the sideboard, so Ki Barrier stays in.", TWO_DROP_NOTE],
      },
    ),
    interactions: [],
  },
  {
    id: "shen-vs-vex",
    myDeck: "shen-greg",
    enemyLegend: "Vex, Gloomist",
    difficulty: { level: "unknown" },
    summary: [],
    caveats: ["Greg's guide has no Vex plan. Everything here is analysis of the card text."],
    strategy: {
      tempo: [
        {
          text: "Greg names Not So Fast as the answer to Switcheroo and Rebuke in Calm/Chaos decks like Vex.",
          provenance: g2,
          cards: ["Not So Fast"],
        },
      ],
    },
    threats: [
      t(
        "Vex, Apathetic",
        "critical",
        "remove",
        "While she is at a battlefield, every unit you play is stunned and can't move that turn. Deflect makes answers cost more.",
        "Play units before she lands, or remove her first; Back Off stuns her in combat.",
      ),
      t(
        "Shadow",
        "high",
        "answer-if-cheap",
        "Enters ready when played to a battlefield, and stuns a unit attacking there.",
        "Attack where Shadow isn't, or bait the stun with a smaller unit.",
      ),
      t(
        "Vex, Mocking",
        "medium",
        "answer-if-cheap",
        "Shield and Tank, and moves to wherever Vex stuns one of your units.",
        "Expect her to arrive at the battlefield you were winning.",
      ),
      t(
        "Vex, Cheerless",
        "medium",
        "answer-if-cheap",
        "In combat, your spells cost 1 energy and 1 power more and theirs cost less.",
        "Cast tricks before combat with her starts.",
      ),
      ...gregChaos(),
    ],
    sideboard: [],
    interactions: [],
  },
  {
    id: "shen-vs-lillia",
    myDeck: "shen-greg",
    enemyLegend: "Lillia, Bashful Bloom",
    difficulty: { level: "unknown" },
    summary: [],
    caveats: ["Greg's guide has no Lillia plan. Everything here is analysis of the card text."],
    strategy: {},
    threats: [
      t(
        "Lilting Lullaby",
        "high",
        "answer-if-cheap",
        "Counters any spell and stops you casting more spells that turn.",
        "Bait it with a cheaper spell before the one that matters. Hush counters it (2 power).",
      ),
      t(
        "Lillia, Protector of Dreams",
        "high",
        "remove",
        "Gives every token unit Tank and grows when tokens are played.",
        "Back Off or Hidden Blade before her tokens take over a battlefield.",
      ),
      t(
        "Lillia, Fae Fawn",
        "medium",
        "answer-if-cheap",
        "Leaves a 3-Might token behind each time she moves.",
        "Make her fight where she lands.",
      ),
    ],
    sideboard: [],
    interactions: [],
  },
  {
    id: "shen-vs-irelia",
    myDeck: "shen-greg",
    enemyLegend: "Irelia, Blade Dancer",
    difficulty: { level: "unknown" },
    summary: [],
    caveats: ["Greg's guide has no Irelia mirror plan. Everything here is analysis of the card text."],
    strategy: {},
    threats: [
      t(
        "Defiant Dance",
        "high",
        "answer-if-cheap",
        "Reaction: +2 to their unit and -2 to yours, a 4-point swing for 1 energy and 1 power.",
        "Defy counters it. Leave margin in combat when they have power open.",
      ),
      t(
        "Irelia, Fervent",
        "medium",
        "answer-if-cheap",
        "Deflect, and +1 Might each time they choose or ready her. The legend readies chosen units.",
        "Spells aimed at her cost 1 more power.",
      ),
      t(
        "Irelia, Graceful",
        "medium",
        "answer-if-cheap",
        "Makes their spells on her cheaper, so they chain tricks.",
        "Expect two tricks in one combat.",
      ),
    ],
    sideboard: [],
    interactions: [],
  },
];

/** Battlefields and legends Greg's guide calls out but which the bans changed. */
export const STALE_ARCHETYPES = [
  {
    name: "Aurora (Dazzling Aurora decks)",
    note: "Greg's guide has a full plan against these, but Dazzling Aurora was banned on November 23, so the plan is not shown.",
  },
];
