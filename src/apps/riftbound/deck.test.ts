import { describe, expect, it } from "vitest";
import { categorise, findCard, GLOSSARY, keywordsOf, LEGENDS, legendKit, segments, SNAPSHOT } from "./cards";
import { DECK_VERSIONS, SHEN_V2 } from "./content/decks";
import { BAN_LIST, FORMAT } from "./content/format";
import { applyAlternative, applySwaps, bump, exportList, planSwaps, total, validate } from "./deck";
import type { SideboardPlan } from "./model";
import { answersIn } from "./helpers";

const v2 = DECK_VERSIONS.find((d) => d.id === SHEN_V2)!;
const err = (ids: string[]) => ids;
const errors = (sw = planSwaps(undefined)) =>
  err(
    validate(v2, sw, FORMAT, BAN_LIST)
      .filter((c) => c.severity === "error")
      .map((c) => c.id),
  );

describe("sideboard checks", () => {
  it("flags unequal swaps", () => {
    const sw = bump(planSwaps(undefined), "ins", "Hush", 1);
    expect(errors(sw)).toContain("balance");
    expect(errors(sw)).toContain("main-size");
  });

  it("accepts a balanced swap and moves the cards", () => {
    let sw = bump(planSwaps(undefined), "ins", "Hush", 1);
    sw = bump(sw, "outs", "Vilemaw", 1);
    expect(errors(sw)).toEqual([]);
    const r = applySwaps(v2, sw);
    expect(r.main.get("Hush")).toBe(1);
    expect(r.main.has("Vilemaw")).toBe(false);
    expect(r.sideboard.get("Vilemaw")).toBe(1);
    expect(total(r.main)).toBe(39);
  });

  it("labels cards the deck version doesn't have as a suggested change", () => {
    const sw = bump(bump(planSwaps(undefined), "ins", "Decree of Unity", 1), "outs", "Vilemaw", 1);
    const owned = validate(v2, sw, FORMAT, BAN_LIST).find((c) => c.id === "owned")!;
    expect(owned.severity).toBe("error");
    expect(owned.detail).toMatch(/suggested deck change/);
  });

  it("checks copy limits across main deck and sideboard", () => {
    const deck = { ...v2, sideboard: [...v2.sideboard, { card: "Defy", qty: 1 }] };
    const ids = validate(deck, planSwaps(undefined), FORMAT, BAN_LIST)
      .filter((c) => c.severity === "error")
      .map((c) => c.id);
    expect(ids).toContain("copies");
  });

  it("checks domain identity, champion, signature limit and bans", () => {
    // An off-domain card the app knows (the lite card file holds what the content names).
    const shen = findCard(v2.legend)!;
    const offCard = SNAPSHOT.cards.find(
      (c) =>
        c.type === "spell" &&
        c.domains.length > 0 &&
        !c.domains.some((d) => shen.domains.includes(d)) &&
        !c.supertypes.includes("signature"),
    )!;
    const off = { ...v2, main: [...v2.main.slice(1), { card: offCard.name, qty: 3 }] };
    expect(
      validate(off, planSwaps(undefined), FORMAT, BAN_LIST).find((c) => c.id === "domains")!.severity,
    ).toBe("error");
    const champ = { ...v2, champion: "Fiora, Victorious" };
    expect(
      validate(champ, planSwaps(undefined), FORMAT, BAN_LIST).find((c) => c.id === "champion")!.severity,
    ).toBe("error");
    const banned = { ...v2, main: [...v2.main.slice(1), { card: "Zhonya's Hourglass", qty: 3 }] };
    expect(
      validate(banned, planSwaps(undefined), FORMAT, BAN_LIST).find((c) => c.id === "bans")!.severity,
    ).toBe("error");
    const sig = { ...v2, main: [...v2.main, { card: "Shadow Dash", qty: 1 }] };
    expect(
      validate(sig, planSwaps(undefined), FORMAT, BAN_LIST).find((c) => c.id === "signature")!.severity,
    ).toBe("error");
  });

  it("warns, not fails, when the official data lists no domain", () => {
    const hush = validate(v2, planSwaps(undefined), FORMAT, BAN_LIST).find((c) => c.id === "domains")!;
    expect(hush.severity).toBe("warning");
    expect(hush.detail).toContain("Hush");
  });

  it("applies an alternative and its restore", () => {
    const plan: SideboardPlan = {
      id: "x",
      deckVersion: SHEN_V2,
      label: "x",
      order: "any",
      ins: [{ card: "Salvage", qty: 1 }],
      outs: [{ card: "Divine Judgment", qty: 1 }],
      alternatives: [],
      provenance: v2.provenance,
      notes: [],
    };
    const sw = applyAlternative(planSwaps(plan), {
      text: "",
      ins: [],
      outs: [{ card: "Kayle, Justified", qty: 1 }],
      restore: [{ card: "Divine Judgment", qty: 1 }],
    });
    expect([...sw.outs]).toEqual([["Kayle, Justified", 1]]);
  });

  it("exports a list with every section", () => {
    const text = exportList(v2, applySwaps(v2, planSwaps(undefined)));
    expect(text).toContain("Legend: Shen, Eye of Twilight");
    expect(text).toContain("Champion: Shen, Leader of the Kinkou Order");
    expect(text).toContain("Main deck (40 with champion):");
    expect(text).toContain("3 Astral Heron");
    expect(text).toContain("6 Calm Rune");
    expect(text).toContain("1 Kinkou Temple");
    expect(text).toContain("Sideboard (10):");
  });
});

describe("card helpers", () => {
  it("knows the legends and their kits", () => {
    expect(LEGENDS.length).toBeGreaterThan(40);
    const vex = findCard("Vex, Gloomist")!;
    expect(legendKit(vex).map((c) => c.name)).toEqual(expect.arrayContaining(["Vex, Apathetic", "Shadow"]));
    expect(findCard("Kennen, Heart of the Tempest")?.type).toBe("legend");
  });

  it("explains keywords with the official reminder text", () => {
    expect(GLOSSARY.get("Tank")).toMatch(/combat damage first/);
    expect(keywordsOf(findCard("Disciple of Shen")!).map((k) => k.keyword)).toContain("Hidden");
  });

  it("splits text into symbols and keywords", () => {
    const segs = segments("[Tank] Pay {energy:2}{rune:calm}: +1 {might}.");
    expect(segs.map((s) => s.kind)).toEqual(["keyword", "text", "energy", "rune", "text", "might", "text"]);
  });

  it("categorises from the text", () => {
    expect(categorise(findCard("Lilting Lullaby")!)).toBe("counter");
    expect(categorise(findCard("Icathian Rain, Kai'Sa")!)).toBe("wipe");
    expect(categorise(findCard("Hidden Blade")!)).toBe("removal");
    expect(categorise(findCard("Defiant Dance")!)).toBe("trick");
  });

  it("matches counterspells by their exact cost rules", () => {
    const rain = answersIn(findCard("Icathian Rain, Kai'Sa")!, v2).map((a) => a.card);
    expect(rain).toContain("Hush");
    expect(rain).not.toContain("Defy");
    const dance = answersIn(findCard("Defiant Dance")!, v2).map((a) => a.card);
    expect(dance).toContain("Defy");
    expect(dance).not.toContain("Hush");
  });
});
