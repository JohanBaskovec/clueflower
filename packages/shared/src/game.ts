import { type RulesConfig, validateRules, weedCount } from "./rules.js";
import { type Rng, shuffle } from "./rng.js";
import type {
  Action,
  Card,
  CardKind,
  Clue,
  GameState,
  Result,
} from "./types.js";

/** Deals a new board and a secret key. */
export function createGame(
  rules: RulesConfig,
  wordPool: readonly string[],
  rng: Rng,
): Result<GameState> {
  const rulesError = validateRules(rules);
  if (rulesError) return { ok: false, error: rulesError };

  const uniqueWords = [...new Set(wordPool.map((w) => w.trim().toUpperCase()))];
  if (uniqueWords.length < rules.cardCount) {
    return {
      ok: false,
      error: `need ${rules.cardCount} words, the pool has ${uniqueWords.length}`,
    };
  }

  const words = shuffle(uniqueWords, rng).slice(0, rules.cardCount);
  const kinds: CardKind[] = shuffle(
    [
      ...Array<CardKind>(rules.flowers).fill("flower"),
      ...Array<CardKind>(rules.amanitas).fill("amanita"),
      ...Array<CardKind>(weedCount(rules)).fill("weed"),
    ],
    rng,
  );
  const cards: Card[] = words.map((word, i) => ({
    word,
    kind: kinds[i] as CardKind,
    revealed: false,
  }));

  return {
    ok: true,
    value: {
      rules: { ...rules },
      cards,
      phase: "clue",
      day: 1,
      hitPoints: rules.hitPoints,
      clue: null,
      guessesLeft: 0,
      guessesMade: 0,
      lossReason: null,
      log: [],
    },
  };
}

/** Flowers not yet found. Works on both full states and player views. */
export function flowersRemaining(game: {
  rules: RulesConfig;
  cards: readonly { kind: CardKind | null; revealed: boolean }[];
}): number {
  const found = game.cards.filter((c) => c.revealed && c.kind === "flower").length;
  return game.rules.flowers - found;
}

/** Lowercase, accents removed: "Pétale" and "petale" compare equal. */
export function normalizeWord(word: string): string {
  return word.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
}

/**
 * Checks a clue against the board. Returns an error message, or null when
 * the clue is legal. Shared by the server, the client form and the AI.
 */
export function validateClue(
  game: { rules: RulesConfig; cards: readonly { word: string; kind: CardKind | null; revealed: boolean }[] },
  clue: Clue,
): string | null {
  const word = clue.word.trim();
  if (!/^\p{L}[\p{L}'-]*$/u.test(word)) {
    return "A clue is a single word (letters, hyphens and apostrophes only).";
  }
  const norm = normalizeWord(word);
  for (const card of game.cards) {
    if (card.revealed) continue;
    const cardNorm = normalizeWord(card.word);
    if (cardNorm === norm) return `"${word}" is on the board.`;
    if (cardNorm.includes(norm) || norm.includes(cardNorm)) {
      return `"${word}" is too close to "${card.word}", which is on the board.`;
    }
  }
  const remaining = flowersRemaining(game);
  if (!Number.isInteger(clue.count) || clue.count < 1 || clue.count > remaining) {
    return `The number must be between 1 and ${remaining}.`;
  }
  return null;
}

/** Deep copy of plain JSON data (game state has no dates, maps or classes). */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Applies one action. Never mutates its input. */
export function applyAction(state: GameState, action: Action): Result<GameState> {
  const next = clone(state);
  switch (action.type) {
    case "giveClue":
      return giveClue(next, { word: action.word.trim(), count: action.count });
    case "guess":
      return guess(next, action.index);
    case "endGuessing":
      return endGuessing(next);
  }
}

function giveClue(state: GameState, clue: Clue): Result<GameState> {
  if (state.phase !== "clue") return { ok: false, error: "It is not time for a clue." };
  const error = validateClue(state, clue);
  if (error) return { ok: false, error };

  state.clue = clue;
  state.guessesLeft = clue.count + state.rules.extraGuesses;
  state.guessesMade = 0;
  state.phase = "guess";
  state.log.push({ type: "clue", day: state.day, clue });
  return { ok: true, value: state };
}

function guess(state: GameState, index: number): Result<GameState> {
  if (state.phase !== "guess") return { ok: false, error: "It is not time to guess." };
  const card = state.cards[index];
  if (!card) return { ok: false, error: "There is no such card." };
  if (card.revealed) return { ok: false, error: "That card is already revealed." };

  card.revealed = true;
  state.guessesMade += 1;
  state.guessesLeft -= 1;
  state.log.push({ type: "reveal", day: state.day, index, word: card.word, kind: card.kind });

  switch (card.kind) {
    case "flower":
      if (flowersRemaining(state) === 0) {
        state.phase = "won";
        state.clue = null;
        state.guessesLeft = 0;
        state.log.push({ type: "won", day: state.day, daysLeft: state.rules.days - state.day });
      } else if (state.guessesLeft <= 0) {
        endDay(state);
      }
      break;
    case "weed":
      endDay(state);
      break;
    case "amanita":
      state.hitPoints = Math.max(0, state.hitPoints - state.rules.amanitaDamage);
      if (state.hitPoints === 0) {
        lose(state, "amanita");
      } else {
        endDay(state);
      }
      break;
  }
  return { ok: true, value: state };
}

function endGuessing(state: GameState): Result<GameState> {
  if (state.phase !== "guess") return { ok: false, error: "It is not time to guess." };
  if (state.guessesMade === 0) {
    return { ok: false, error: "Pick at least one card before stopping." };
  }
  state.log.push({ type: "endGuessing", day: state.day });
  endDay(state);
  return { ok: true, value: state };
}

function endDay(state: GameState): void {
  if (state.day >= state.rules.days) {
    lose(state, "outOfDays");
    return;
  }
  state.day += 1;
  state.phase = "clue";
  state.clue = null;
  state.guessesLeft = 0;
  state.guessesMade = 0;
}

function lose(state: GameState, reason: "amanita" | "outOfDays"): void {
  state.phase = "lost";
  state.lossReason = reason;
  state.clue = null;
  state.guessesLeft = 0;
  state.log.push({ type: "lost", day: state.day, reason });
}
