import { describe, expect, it } from "vitest";
import {
  type Action,
  applyAction,
  canPickCard,
  type CardKind,
  createGame,
  DEFAULT_RULES,
  flowersLeftFor,
  type GameState,
  isRuledOut,
  type RulesConfig,
  problemText,
  type Seat,
  seededRng,
  totalFlowersLeft,
  validateClue,
  viewFor,
  WORDS,
} from "./index.js";

function newGame(rules: RulesConfig = DEFAULT_RULES, seed = 1): GameState {
  const result = createGame(rules, "en", seededRng(seed));
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

type Move = Action | ((state: GameState, seat: Seat) => Action);
const resolve = (state: GameState, seat: Seat, move: Move): Action =>
  typeof move === "function" ? move(state, seat) : move;

function play(state: GameState, ...moves: [Seat, Move][]): GameState {
  let current = state;
  for (const [seat, move] of moves) {
    const action = resolve(current, seat, move);
    const result = applyAction(current, seat, action);
    if (!result.ok) throw new Error(`${seat} ${action.type}: ${result.error}`);
    current = result.value;
  }
  return current;
}

/** Cards still in play for `side` whose kinds on sides a and b match. */
function find(state: GameState, side: Seat, a: CardKind | "*", b: CardKind | "*"): number[] {
  return state.cards.flatMap((c, i) =>
    !c.bloomed && !c.revealed[side] && (a === "*" || c.key.a === a) && (b === "*" || c.key.b === b)
      ? [i]
      : [],
  );
}

/** A clue (with a word that is never on the board) for the giver's first `count` flowers still to find. */
const clue =
  (count = 1): Move =>
  (state, seat) => ({
    type: "giveClue",
    word: "zzzyx",
    targets: state.cards.flatMap((c, i) => (c.key[seat] === "flower" && !c.bloomed ? [i] : [])).slice(0, count),
  });
const pick = (index: number | undefined): Action => {
  if (index === undefined) throw new Error("no such card");
  return { type: "guess", index };
};

describe("createGame", () => {
  it("deals each side 9 flowers, 13 weeds and 3 Amanitas", () => {
    const state = newGame();
    expect(state.cards).toHaveLength(25);
    for (const side of ["a", "b"] as const) {
      const count = (kind: CardKind) => state.cards.filter((c) => c.key[side] === kind).length;
      expect([count("flower"), count("weed"), count("amanita")]).toEqual([9, 13, 3]);
    }
    expect(new Set(state.cards.map((c) => c.word)).size).toBe(25);
  });

  it("overlaps the two sides: 3 shared flowers, 1 shared Amanita, 1 flower that is the other's Amanita", () => {
    const state = newGame();
    expect(find(state, "a", "flower", "flower")).toHaveLength(3);
    expect(find(state, "a", "amanita", "amanita")).toHaveLength(1);
    expect(find(state, "a", "flower", "amanita")).toHaveLength(1);
    expect(find(state, "a", "amanita", "flower")).toHaveLength(1);
    expect(find(state, "a", "amanita", "weed")).toHaveLength(1);
    expect(find(state, "a", "weed", "amanita")).toHaveLength(1);
    expect(totalFlowersLeft(state)).toBe(15);
  });

  it("starts on day 1 of 9 with nobody chosen to give the first clue", () => {
    const state = newGame();
    expect(state).toMatchObject({ phase: "clue", day: 1, clueGiver: null });
    expect(state.rules.days).toBe(9);
  });

  it("is reproducible with the same seed", () => {
    expect(newGame(DEFAULT_RULES, 42).cards).toEqual(newGame(DEFAULT_RULES, 42).cards);
  });

  it("rejects a key that does not fit", () => {
    expect(createGame({ ...DEFAULT_RULES, flowers: 20 }, "en", seededRng(1)).ok).toBe(false);
    expect(createGame({ ...DEFAULT_RULES, sharedFlowers: 10 }, "en", seededRng(1)).ok).toBe(false);
  });

  it("deals words in the chosen language", () => {
    const result = createGame(DEFAULT_RULES, "fr", seededRng(3));
    if (!result.ok) throw new Error(result.error.code);
    expect(result.value.language).toBe("fr");
    expect(result.value.cards.every((c) => WORDS.fr.includes(c.word))).toBe(true);
  });
});

describe("who gives clues", () => {
  it("lets either Gardener give the first clue, then the other picks", () => {
    const state = play(newGame(), ["b", clue()]);
    expect(state).toMatchObject({ phase: "guess", clueGiver: "b" });
    expect(applyAction(state, "b", pick(0)).ok).toBe(false);
    expect(applyAction(state, "a", resolve(state, "a", clue())).ok).toBe(false);
  });

  it("lets a Gardener hand the first clue to their partner", () => {
    const state = play(newGame(), ["a", { type: "pass" }]);
    expect(state.clueGiver).toBe("b");
    expect(applyAction(state, "a", resolve(state, "a", clue())).ok).toBe(false);
    expect(applyAction(state, "b", { type: "pass" }).ok).toBe(false);
  });

  it("alternates the clue giver each day", () => {
    let state = play(newGame(), ["a", clue()]);
    state = play(state, ["b", pick(find(state, "a", "weed", "*")[0])]);
    expect(state).toMatchObject({ phase: "clue", day: 2, clueGiver: "b" });
    state = play(state, ["b", clue()], ["a", pick(find(state, "b", "*", "weed")[0])]);
    expect(state).toMatchObject({ day: 3, clueGiver: "a" });
  });

  it("gives every clue to the partner once a Gardener's flowers have all bloomed", () => {
    let state = play(newGame(), ["a", clue(9)]);
    for (const index of find(state, "a", "flower", "*")) state = play(state, ["b", pick(index)]);
    expect(flowersLeftFor(state, "a")).toBe(0);
    // Finding a's last flower ends the day by itself, and b keeps the clues from then on.
    expect(state).toMatchObject({ phase: "clue", day: 2, clueGiver: "b" });
    state = play(state, ["b", clue()], ["a", pick(find(state, "b", "*", "weed")[0])]);
    expect(state).toMatchObject({ day: 3, clueGiver: "b" });
    expect(applyAction(state, "a", resolve(state, "a", clue())).ok).toBe(false);
  });
});

describe("clues", () => {
  it("rejects words on the board and words containing them", () => {
    const state = newGame();
    const boardWord = state.cards[0]!.word;
    expect(validateClue(state.cards, 9, { word: boardWord.toLowerCase(), count: 1 })).toEqual({
      code: "clueOnBoard",
      params: { word: boardWord.toLowerCase() },
    });
    expect(validateClue(state.cards, 9, { word: `${boardWord}ish`, count: 1 })?.code).toBe("clueTooClose");
  });

  it("compares French clues without accents and accepts apostrophes", () => {
    const cards = [{ word: "ÉTOILE", bloomed: false }];
    expect(validateClue(cards, 9, { word: "etoile", count: 1 })?.code).toBe("clueOnBoard");
    expect(validateClue(cards, 9, { word: "aujourd'hui", count: 1 })).toBeNull();
    expect(validateClue(cards, 9, { word: "pétale", count: 1 })).toBeNull();
  });

  it("describes problems in either language", () => {
    const p = validateClue([{ word: "ÉTOILE", bloomed: false }], 9, { word: "étoile", count: 1 })!;
    expect(problemText(p, "en")).toBe('"étoile" is on the board.');
    expect(problemText(p, "fr")).toBe("«\u00a0étoile\u00a0» est sur le plateau.");
    expect(problemText({ code: "clueCount", params: { max: 4 } }, "fr")).toBe("Le nombre doit être entre 1 et 4.");
  });

  it("allows words of bloomed cards", () => {
    let state = play(newGame(), ["a", clue()]);
    const flower = find(state, "a", "flower", "*")[0]!;
    state = play(state, ["b", pick(flower)]);
    expect(validateClue(state.cards, 8, { word: state.cards[flower]!.word, count: 1 })).toBeNull();
  });

  it("limits the number to the clue giver's own flowers left", () => {
    const state = newGame();
    expect(validateClue(state.cards, 9, { word: "two words", count: 1 })).not.toBeNull();
    expect(validateClue(state.cards, 9, { word: "zzzyx", count: 0 })).not.toBeNull();
    expect(validateClue(state.cards, 9, { word: "zzzyx", count: 10 })).not.toBeNull();
    expect(validateClue(state.cards, 9, { word: "zzzyx", count: 9 })).toBeNull();
  });
});

describe("picking", () => {
  it("judges each pick by the clue giver's side of the key", () => {
    let state = play(newGame(), ["a", clue()]);
    // A flower for b but a weed for a: a weed, because a gave the clue.
    state = play(state, ["b", pick(find(state, "a", "weed", "flower")[0])]);
    expect(state.phase).toBe("clue");
    expect(state.log.at(-1)).toMatchObject({ type: "reveal", side: "a", kind: "weed" });
  });

  it("keeps the turn going on a flower, with no limit by default", () => {
    let state = play(newGame(), ["a", clue(1)]);
    const flowers = find(state, "a", "flower", "*");
    state = play(state, ["b", pick(flowers[0])], ["b", pick(flowers[1])], ["b", pick(flowers[2])]);
    expect(state.phase).toBe("guess");
    expect(totalFlowersLeft(state)).toBe(12);
  });

  it("caps picks at the number plus extraGuesses when set", () => {
    let state = play(newGame({ ...DEFAULT_RULES, extraGuesses: 1 }), ["a", clue(1)]);
    const flowers = find(state, "a", "flower", "*");
    state = play(state, ["b", pick(flowers[0])], ["b", pick(flowers[1])]);
    expect(state).toMatchObject({ phase: "clue", day: 2 });
  });

  it("leaves a weed in play for the other side", () => {
    let state = play(newGame(), ["a", clue()]);
    const card = find(state, "a", "weed", "flower")[0]!;
    state = play(state, ["b", pick(card)]);
    expect(state.cards[card]).toMatchObject({ bloomed: false, revealed: { a: true, b: false } });
    // b now gives the clue and a can still find it as b's flower.
    state = play(state, ["b", clue()], ["a", pick(card)]);
    expect(state.cards[card]!.bloomed).toBe(true);
  });

  it("refuses a card already picked for the same clue giver", () => {
    let state = play(newGame(), ["a", clue()]);
    const card = find(state, "a", "weed", "weed")[0]!;
    state = play(state, ["b", pick(card)], ["b", clue()], ["a", pick(find(state, "b", "*", "weed")[0])]);
    state = play(state, ["a", clue()]);
    expect(applyAction(state, "b", pick(card)).ok).toBe(false);
  });

  it("loses at once on an Amanita from the clue giver's side", () => {
    let state = play(newGame(), ["a", clue()]);
    state = play(state, ["b", pick(find(state, "a", "amanita", "flower")[0])]);
    expect(state).toMatchObject({ phase: "lost", lossReason: "amanita" });
  });

  it("only costs a hit point when the Gardeners have more", () => {
    let state = play(newGame({ ...DEFAULT_RULES, hitPoints: 2 }), ["a", clue()]);
    state = play(state, ["b", pick(find(state, "a", "amanita", "weed")[0])]);
    expect(state).toMatchObject({ phase: "clue", hitPoints: 1 });
  });

  it("rules out the picker's other Amanitas once the one that is their partner's flower has bloomed", () => {
    let state = play(newGame(), ["a", clue()]);
    // An Amanita on b's side and a weed on a's: b may pick it while it could still be a's flower.
    const other = find(state, "a", "weed", "amanita")[0]!;
    expect(canPickCard(viewFor(state, "b"), other)).toBe(true);
    // A flower for a and an Amanita for b: the one Amanita of b's that is a flower for a.
    state = play(state, ["b", pick(find(state, "a", "flower", "amanita")[0])]);
    expect(state.phase).toBe("guess");
    const refused = applyAction(state, "b", pick(other));
    expect(refused.ok || refused.error.code).toBe("amanitaRuledOut");
    expect(canPickCard(viewFor(state, "b"), other)).toBe(false);
    // Also the shared Amanita, and also in sudden death.
    const shared = find(state, "a", "amanita", "amanita")[0]!;
    expect(isRuledOut(viewFor(state, "b"), shared)).toBe(true);
    // a's own Amanitas are not affected.
    expect(isRuledOut(viewFor(state, "a"), find(state, "b", "amanita", "weed")[0]!)).toBe(false);
  });

  it("rules out the picker's other weeds once the 5 that are their partner's flowers have bloomed", () => {
    let state = play(newGame(), ["a", clue()]);
    const other = find(state, "a", "weed", "weed")[0]!;
    const partnerFlowers = find(state, "a", "flower", "weed");
    expect(partnerFlowers).toHaveLength(5);
    for (const index of partnerFlowers.slice(0, 4)) state = play(state, ["b", pick(index)]);
    expect(isRuledOut(viewFor(state, "b"), other)).toBe(false);
    state = play(state, ["b", pick(partnerFlowers[4])]);
    expect(state.phase).toBe("guess");
    const refused = applyAction(state, "b", pick(other));
    expect(refused.ok ? null : refused.error).toEqual({ code: "weedRuledOut", params: { count: 5 } });
    expect(canPickCard(viewFor(state, "b"), other)).toBe(false);
    // b's Amanitas are not ruled out by this.
    expect(isRuledOut(viewFor(state, "b"), find(state, "a", "weed", "amanita")[0]!)).toBe(false);
  });

  it("rules out Amanitas in sudden death too", () => {
    let state = weedEveryDay(newGame());
    state = play(state, ["b", pick(find(state, "a", "flower", "amanita")[0])]);
    const refused = applyAction(state, "b", pick(find(state, "a", "amanita", "amanita")[0]));
    expect(refused.ok || refused.error.code).toBe("amanitaRuledOut");
  });

  it("requires one pick before stopping, and only from the guesser", () => {
    let state = play(newGame(), ["a", clue()]);
    expect(applyAction(state, "b", { type: "endGuessing" }).ok).toBe(false);
    state = play(state, ["b", pick(find(state, "a", "flower", "*")[0])]);
    expect(applyAction(state, "a", { type: "endGuessing" }).ok).toBe(false);
    state = play(state, ["b", { type: "endGuessing" }]);
    expect(state).toMatchObject({ phase: "clue", day: 2, clueGiver: "b" });
  });

  it("never mutates the previous state", () => {
    const state = play(newGame(), ["a", clue()]);
    const before = JSON.parse(JSON.stringify(state));
    play(state, ["b", pick(0)]);
    expect(state).toEqual(before);
  });
});

describe("end of game", () => {
  it("wins when all 15 flowers bloom, scoring the days left", () => {
    let state = play(newGame(), ["a", clue(9)]);
    for (const index of find(state, "a", "flower", "*")) state = play(state, ["b", pick(index)]);
    state = play(state, ["b", clue(6)]);
    for (const index of find(state, "b", "*", "flower")) state = play(state, ["a", pick(index)]);
    expect(state.phase).toBe("won");
    expect(state.log.at(-1)).toEqual({ type: "won", day: 2, daysLeft: 7 });
  });

  it("loses when the 9th day ends with flowers left and sudden death is off", () => {
    const state = weedEveryDay(newGame({ ...DEFAULT_RULES, suddenDeath: false }));
    expect(state).toMatchObject({ phase: "lost", lossReason: "outOfDays" });
  });
});

/** Plays every day of the season with a weed pick, so no flower blooms. */
function weedEveryDay(start: GameState): GameState {
  let state = start;
  for (let day = 1; day <= state.rules.days; day++) {
    const giver: Seat = day % 2 ? "a" : "b";
    const guesser: Seat = giver === "a" ? "b" : "a";
    const weed = state.cards.findIndex((c) => !c.revealed[giver] && c.key[giver] === "weed");
    state = play(state, [giver, clue()], [guesser, pick(weed)]);
  }
  return state;
}

describe("sudden death", () => {
  it("starts when the 9th day ends with flowers left", () => {
    const state = weedEveryDay(newGame());
    expect(state).toMatchObject({ phase: "suddenDeath", day: 9, clueGiver: null });
    expect(state.log.at(-1)).toEqual({ type: "suddenDeath", day: 9 });
  });

  it("allows no more clues", () => {
    const state = weedEveryDay(newGame());
    expect(applyAction(state, "a", resolve(state, "a", clue())).ok).toBe(false);
    expect(applyAction(state, "a", { type: "endGuessing" }).ok).toBe(false);
  });

  it("lets either Gardener pick, judged by their partner's side", () => {
    let state = weedEveryDay(newGame());
    state = play(state, ["a", pick(find(state, "b", "*", "flower")[0])]);
    state = play(state, ["b", pick(find(state, "a", "flower", "*")[0])]);
    expect(state.phase).toBe("suddenDeath");
    expect(totalFlowersLeft(state)).toBeLessThan(15);
  });

  it("loses on a weed", () => {
    let state = weedEveryDay(newGame());
    state = play(state, ["a", pick(find(state, "b", "flower", "weed")[0])]);
    expect(state).toMatchObject({ phase: "lost", lossReason: "suddenDeath" });
  });

  it("loses on an Amanita even with hit points to spare", () => {
    let state = weedEveryDay(newGame({ ...DEFAULT_RULES, hitPoints: 3 }));
    state = play(state, ["b", pick(find(state, "a", "amanita", "*")[0])]);
    expect(state).toMatchObject({ phase: "lost", lossReason: "amanita" });
  });

  it("wins when the last flower blooms", () => {
    let state = weedEveryDay(newGame());
    for (const index of find(state, "a", "flower", "*")) state = play(state, ["b", pick(index)]);
    expect(applyAction(state, "b", pick(find(state, "b", "*", "flower")[0])).ok).toBe(false);
    for (const index of find(state, "b", "*", "flower")) state = play(state, ["a", pick(index)]);
    expect(state.phase).toBe("won");
    expect(state.log.at(-1)).toEqual({ type: "won", day: 9, daysLeft: 0 });
  });
});

describe("viewFor", () => {
  it("shows each Gardener only their own side of the key", () => {
    const state = newGame();
    for (const seat of ["a", "b"] as const) {
      const view = viewFor(state, seat);
      expect(view.cards.map((c) => c.yours)).toEqual(state.cards.map((c) => c.key[seat]));
      expect(view.cards.every((c) => c.theirs === null)).toBe(true);
      expect(JSON.stringify(view)).not.toContain('"key"');
    }
  });

  it("reveals the partner's kind only where a pick showed it", () => {
    let state = play(newGame(), ["a", clue()]);
    const card = find(state, "a", "weed", "flower")[0]!;
    state = play(state, ["b", pick(card)]);
    const b = viewFor(state, "b");
    expect(b.cards[card]).toMatchObject({ yours: "flower", theirs: "weed", pickedForThem: true });
    expect(b.cards.filter((c) => c.theirs !== null)).toHaveLength(1);
    expect(viewFor(state, "a").cards[card]).toMatchObject({ yours: "weed", theirs: null, pickedForYou: true });
  });

  it("shows both sides once the game ends", () => {
    let state = play(newGame(), ["a", clue()]);
    state = play(state, ["b", pick(find(state, "a", "amanita", "*")[0])]);
    expect(viewFor(state, "b").cards.every((c) => c.theirs !== null)).toBe(true);
  });
});

describe("clue targets", () => {
  const ownFlowers = (state: GameState, seat: Seat) =>
    state.cards.flatMap((c, i) => (c.key[seat] === "flower" && !c.bloomed ? [i] : []));

  it("sets the clue's number from the chosen cards and logs them", () => {
    const state = newGame();
    const targets = ownFlowers(state, "a").slice(0, 3);
    const next = play(state, ["a", { type: "giveClue", word: "zzzyx", targets }]);
    expect(next.clue).toEqual({ word: "zzzyx", count: 3 });
    expect(next.log.at(-1)).toEqual({ type: "clue", day: 1, by: "a", clue: { word: "zzzyx", count: 3 }, targets });
  });

  it("refuses repeats and cards that are not the giver's flowers", () => {
    const state = newGame();
    const [flower] = ownFlowers(state, "a");
    const weed = find(state, "a", "weed", "*")[0]!;
    const give = (targets: number[]) => applyAction(state, "a", { type: "giveClue", word: "zzzyx", targets });
    expect(give([flower!, flower!])).toEqual({ ok: false, error: { code: "clueTarget" } });
    expect(give([weed])).toEqual({ ok: false, error: { code: "clueTarget" } });
    expect(give([99])).toEqual({ ok: false, error: { code: "clueTarget" } });
  });

  it("accepts a clue with no targets: its number is 0, and the Seeker still picks", () => {
    let state = play(newGame({ ...DEFAULT_RULES, extraGuesses: 0 }), ["a", { type: "giveClue", word: "zzzyx", targets: [] }]);
    expect(state).toMatchObject({ phase: "guess", clue: { word: "zzzyx", count: 0 }, guessesLeft: 1 });
    state = play(state, ["b", pick(find(state, "a", "flower", "*")[0])]);
    expect(state).toMatchObject({ phase: "clue", day: 2 });
  });

  it("refuses a flower that has already bloomed", () => {
    let state = play(newGame(), ["a", clue()]);
    const target = (state.log.at(-1) as { targets: number[] }).targets[0]!;
    state = play(state, ["b", pick(target)], ["b", { type: "endGuessing" }]);
    // Day 2 is b's; a clues again on day 3.
    state = play(state, ["b", clue()], ["a", pick(find(state, "b", "*", "weed")[0])]);
    expect(applyAction(state, "a", { type: "giveClue", word: "zzzyx", targets: [target] }).ok).toBe(false);
  });

  it("hides the partner's targets until the game ends", () => {
    let state = play(newGame(), ["a", clue(2)]);
    const clueEvent = (seat: Seat) => viewFor(state, seat).log.find((e) => e.type === "clue");
    expect(clueEvent("a")).toHaveProperty("targets");
    expect(clueEvent("b")).not.toHaveProperty("targets");
    state = play(state, ["b", pick(find(state, "a", "amanita", "*")[0])]);
    expect(state.phase).toBe("lost");
    expect(clueEvent("b")).toHaveProperty("targets");
  });
});

describe("player clues", () => {
  it("trusts the players' words: board words, close words and phrases are accepted", () => {
    const state = newGame();
    const flower = state.cards.findIndex((c) => c.key.a === "flower");
    const boardWord = state.cards[0]!.word;
    for (const word of [boardWord.toLowerCase(), `${boardWord}ish`, "porte-avion", "two words"]) {
      const result = applyAction(state, "a", { type: "giveClue", word, targets: [flower] });
      expect(result.ok, word).toBe(true);
    }
  });

  it("refuses only an empty clue", () => {
    const state = newGame();
    const flower = state.cards.findIndex((c) => c.key.a === "flower");
    expect(applyAction(state, "a", { type: "giveClue", word: "   ", targets: [flower] })).toEqual({
      ok: false,
      error: { code: "clueEmpty" },
    });
  });
});
