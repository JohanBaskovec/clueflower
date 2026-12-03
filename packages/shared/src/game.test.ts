import { describe, expect, it } from "vitest";
import {
  applyAction,
  createGame,
  DEFAULT_RULES,
  flowersRemaining,
  type GameState,
  type RulesConfig,
  seededRng,
  validateClue,
  viewFor,
  WORDS,
  type Action,
} from "./index.js";

function newGame(rules: RulesConfig = DEFAULT_RULES, seed = 1): GameState {
  const result = createGame(rules, WORDS, seededRng(seed));
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

function play(state: GameState, ...actions: Action[]): GameState {
  let current = state;
  for (const action of actions) {
    const result = applyAction(current, action);
    if (!result.ok) throw new Error(`${action.type}: ${result.error}`);
    current = result.value;
  }
  return current;
}

const indexesOf = (state: GameState, kind: string) =>
  state.cards.flatMap((c, i) => (c.kind === kind && !c.revealed ? [i] : []));

/** A clue word that is never on the board. */
const clue = (count: number): Action => ({ type: "giveClue", word: "zzzyx", count });

describe("createGame", () => {
  it("deals the configured number of each card", () => {
    const state = newGame();
    expect(state.cards).toHaveLength(25);
    expect(indexesOf(state, "flower")).toHaveLength(9);
    expect(indexesOf(state, "amanita")).toHaveLength(1);
    expect(indexesOf(state, "weed")).toHaveLength(15);
    expect(new Set(state.cards.map((c) => c.word)).size).toBe(25);
  });

  it("is reproducible with the same seed", () => {
    expect(newGame(DEFAULT_RULES, 42).cards).toEqual(newGame(DEFAULT_RULES, 42).cards);
  });

  it("supports a bigger variant board", () => {
    const state = newGame({ ...DEFAULT_RULES, cardCount: 36, amanitas: 3, hitPoints: 3 });
    expect(state.cards).toHaveLength(36);
    expect(indexesOf(state, "amanita")).toHaveLength(3);
    expect(state.hitPoints).toBe(3);
  });

  it("rejects impossible rules", () => {
    const result = createGame({ ...DEFAULT_RULES, flowers: 30 }, WORDS, seededRng(1));
    expect(result.ok).toBe(false);
  });
});

describe("clues", () => {
  it("rejects words on the board and words containing them", () => {
    const state = newGame();
    const boardWord = state.cards[0]!.word;
    expect(validateClue(state, { word: boardWord.toLowerCase(), count: 1 })).toMatch(/on the board/);
    expect(validateClue(state, { word: `${boardWord}ish`, count: 1 })).toMatch(/too close/);
  });

  it("rejects multi-word clues and out-of-range numbers", () => {
    const state = newGame();
    expect(validateClue(state, { word: "two words", count: 1 })).not.toBeNull();
    expect(validateClue(state, { word: "zzzyx", count: 0 })).not.toBeNull();
    expect(validateClue(state, { word: "zzzyx", count: 10 })).not.toBeNull();
    expect(validateClue(state, { word: "zzzyx", count: 9 })).toBeNull();
  });

  it("allows count + extraGuesses guesses", () => {
    const state = play(newGame(), clue(2));
    expect(state.phase).toBe("guess");
    expect(state.guessesLeft).toBe(3);
  });
});

describe("guessing", () => {
  it("keeps the turn going on a flower", () => {
    let state = play(newGame(), clue(2));
    state = play(state, { type: "guess", index: indexesOf(state, "flower")[0]! });
    expect(state.phase).toBe("guess");
    expect(flowersRemaining(state)).toBe(8);
  });

  it("ends the day on a weed", () => {
    let state = play(newGame(), clue(2));
    state = play(state, { type: "guess", index: indexesOf(state, "weed")[0]! });
    expect(state.phase).toBe("clue");
    expect(state.day).toBe(2);
  });

  it("ends the day when guesses run out", () => {
    let state = play(newGame(), clue(1));
    const flowers = indexesOf(state, "flower");
    state = play(state, { type: "guess", index: flowers[0]! }, { type: "guess", index: flowers[1]! });
    expect(state.phase).toBe("clue");
    expect(state.day).toBe(2);
  });

  it("loses at once on the Amanita with default rules", () => {
    let state = play(newGame(), clue(1));
    state = play(state, { type: "guess", index: indexesOf(state, "amanita")[0]! });
    expect(state.phase).toBe("lost");
    expect(state.lossReason).toBe("amanita");
  });

  it("only costs a hit point when the Gardeners have more", () => {
    let state = newGame({ ...DEFAULT_RULES, amanitas: 2, hitPoints: 2 });
    state = play(state, clue(1), { type: "guess", index: indexesOf(state, "amanita")[0]! });
    expect(state.phase).toBe("clue");
    expect(state.hitPoints).toBe(1);
    state = play(state, clue(1), { type: "guess", index: indexesOf(state, "amanita")[0]! });
    expect(state.phase).toBe("lost");
  });

  it("requires one guess before stopping", () => {
    const state = play(newGame(), clue(1));
    expect(applyAction(state, { type: "endGuessing" }).ok).toBe(false);
  });

  it("rejects actions in the wrong phase", () => {
    const state = newGame();
    expect(applyAction(state, { type: "guess", index: 0 }).ok).toBe(false);
    expect(applyAction(play(state, clue(1)), clue(1)).ok).toBe(false);
  });

  it("never mutates the previous state", () => {
    const state = play(newGame(), clue(1));
    const before = JSON.parse(JSON.stringify(state));
    play(state, { type: "guess", index: 0 });
    expect(state).toEqual(before);
  });
});

describe("end of game", () => {
  it("wins when every flower blooms, scoring the days left", () => {
    let state = play(newGame(), clue(9));
    for (const index of indexesOf(state, "flower")) {
      state = play(state, { type: "guess", index });
    }
    expect(state.phase).toBe("won");
    expect(state.log.at(-1)).toEqual({ type: "won", day: 1, daysLeft: 5 });
  });

  it("loses when the last day ends with flowers left", () => {
    let state = newGame({ ...DEFAULT_RULES, days: 2 });
    for (let day = 0; day < 2; day++) {
      state = play(state, clue(1), { type: "guess", index: indexesOf(state, "weed")[0]! });
    }
    expect(state.phase).toBe("lost");
    expect(state.lossReason).toBe("outOfDays");
  });
});

describe("viewFor", () => {
  it("hides unrevealed kinds from the Seeker only", () => {
    let state = play(newGame(), clue(1));
    const flower = indexesOf(state, "flower")[0]!;
    state = play(state, { type: "guess", index: flower });

    const seeker = viewFor(state, "seeker");
    expect(seeker.cards[flower]!.kind).toBe("flower");
    expect(seeker.cards.filter((c) => c.kind !== null)).toHaveLength(1);
    expect(JSON.stringify(seeker.cards)).not.toContain("amanita");

    const giver = viewFor(state, "clueGiver");
    expect(giver.cards.every((c) => c.kind !== null)).toBe(true);
  });

  it("shows the whole key to everyone once the game ends", () => {
    let state = play(newGame(), clue(1));
    state = play(state, { type: "guess", index: indexesOf(state, "amanita")[0]! });
    expect(viewFor(state, "seeker").cards.every((c) => c.kind !== null)).toBe(true);
  });
});
