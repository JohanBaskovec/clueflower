import { keyLayout, type RulesConfig, totalFlowers, validateRules } from "./rules.js";
import { type Rng, shuffle } from "./rng.js";
import {
  type Action,
  type Card,
  type CardKind,
  type Clue,
  type GameState,
  type LossReason,
  partnerOf,
  type Result,
  type Seat,
} from "./types.js";

/** Deals a new board and the two sides of the secret key. */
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

  const layout = keyLayout(rules);
  const pairs: [CardKind, CardKind][] = [];
  const add = (count: number, a: CardKind, b: CardKind) => {
    for (let i = 0; i < count; i++) pairs.push([a, b]);
  };
  add(layout.flowerFlower, "flower", "flower");
  add(layout.amanitaAmanita, "amanita", "amanita");
  add(layout.flowerAmanita, "flower", "amanita");
  add(layout.flowerAmanita, "amanita", "flower");
  add(layout.flowerWeed, "flower", "weed");
  add(layout.flowerWeed, "weed", "flower");
  add(layout.amanitaWeed, "amanita", "weed");
  add(layout.amanitaWeed, "weed", "amanita");
  add(layout.weedWeed, "weed", "weed");

  const words = shuffle(uniqueWords, rng).slice(0, rules.cardCount);
  const keys = shuffle(pairs, rng);
  const cards: Card[] = words.map((word, i) => {
    const [a, b] = keys[i] as [CardKind, CardKind];
    return { word, key: { a, b }, revealed: { a: false, b: false }, bloomed: false };
  });

  return {
    ok: true,
    value: {
      rules: { ...rules },
      cards,
      phase: "clue",
      day: 1,
      hitPoints: rules.hitPoints,
      clueGiver: null,
      clue: null,
      guessesLeft: 0,
      guessesMade: 0,
      lossReason: null,
      log: [],
    },
  };
}

/** Flowers on one Gardener's side of the key that have not bloomed yet. */
export function flowersLeftFor(state: GameState, seat: Seat): number {
  return state.cards.filter((c) => c.key[seat] === "flower" && !c.bloomed).length;
}

/** Flowers still to find, both sides together. Works on states and views. */
export function totalFlowersLeft(game: {
  rules: RulesConfig;
  cards: readonly { bloomed: boolean }[];
}): number {
  return totalFlowers(game.rules) - game.cards.filter((c) => c.bloomed).length;
}

/**
 * Who picks cards for the current clue, if anyone. In sudden death either
 * Gardener may pick; see `canPick`.
 */
export function guesserOf(game: { phase: GameState["phase"]; clueGiver: Seat | null }): Seat | null {
  return game.phase === "guess" && game.clueGiver ? partnerOf(game.clueGiver) : null;
}

/**
 * Whether a Gardener may pick a card now. Every pick looks for the partner's
 * flowers, so in sudden death a Gardener whose partner's flowers have all
 * bloomed has nothing left to pick.
 */
export function canPick(state: GameState, seat: Seat): boolean {
  if (state.phase === "guess") return state.clueGiver === partnerOf(seat);
  if (state.phase === "suddenDeath") return flowersLeftFor(state, partnerOf(seat)) > 0;
  return false;
}

/** Lowercase, accents removed: "Pétale" and "petale" compare equal. */
export function normalizeWord(word: string): string {
  return word.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
}

/**
 * Checks a clue against the board. `flowersLeft` is the clue giver's own
 * flowers still to find. Returns an error message, or null when the clue is
 * legal. Shared by the server, the client form and the AI.
 */
export function validateClue(
  cards: readonly { word: string; bloomed: boolean }[],
  flowersLeft: number,
  clue: Clue,
): string | null {
  const word = clue.word.trim();
  if (!/^\p{L}[\p{L}'-]*$/u.test(word)) {
    return "A clue is a single word (letters, hyphens and apostrophes only).";
  }
  const norm = normalizeWord(word);
  for (const card of cards) {
    if (card.bloomed) continue;
    const cardNorm = normalizeWord(card.word);
    if (cardNorm === norm) return `"${word}" is on the board.`;
    if (cardNorm.includes(norm) || norm.includes(cardNorm)) {
      return `"${word}" is too close to "${card.word}", which is on the board.`;
    }
  }
  if (!Number.isInteger(clue.count) || clue.count < 1 || clue.count > flowersLeft) {
    return `The number must be between 1 and ${flowersLeft}.`;
  }
  return null;
}

/** Deep copy of plain JSON data (game state has no dates, maps or classes). */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Applies one Gardener's action. Never mutates its input. */
export function applyAction(state: GameState, seat: Seat, action: Action): Result<GameState> {
  const next = clone(state);
  switch (action.type) {
    case "giveClue":
      return giveClue(next, seat, { word: action.word.trim(), count: action.count });
    case "guess":
      return guess(next, seat, action.index);
    case "endGuessing":
      return endGuessing(next, seat);
    case "pass":
      return pass(next, seat);
  }
}

function giveClue(state: GameState, seat: Seat, clue: Clue): Result<GameState> {
  if (state.phase !== "clue") return { ok: false, error: "It is not time for a clue." };
  if (state.clueGiver !== null && state.clueGiver !== seat) {
    return { ok: false, error: "Your partner gives the clue today." };
  }
  const flowersLeft = flowersLeftFor(state, seat);
  if (flowersLeft === 0) return { ok: false, error: "All your flowers have bloomed already." };
  const error = validateClue(state.cards, flowersLeft, clue);
  if (error) return { ok: false, error };

  state.clueGiver = seat;
  state.clue = clue;
  state.guessesLeft = state.rules.extraGuesses === null ? null : clue.count + state.rules.extraGuesses;
  state.guessesMade = 0;
  state.phase = "guess";
  state.log.push({ type: "clue", day: state.day, by: seat, clue });
  return { ok: true, value: state };
}

function pass(state: GameState, seat: Seat): Result<GameState> {
  if (state.phase !== "clue" || state.clueGiver !== null) {
    return { ok: false, error: "Only the first clue of the season can be handed over." };
  }
  state.clueGiver = partnerOf(seat);
  state.log.push({ type: "pass", day: state.day, by: seat });
  return { ok: true, value: state };
}

function guess(state: GameState, seat: Seat, index: number): Result<GameState> {
  if (state.phase === "suddenDeath") return suddenDeathPick(state, seat, index);
  const giver = state.clueGiver;
  if (state.phase !== "guess" || giver === null) return { ok: false, error: "It is not time to pick." };
  if (seat === giver) return { ok: false, error: "You gave this clue; your partner picks." };
  const card = state.cards[index];
  if (!card) return { ok: false, error: "There is no such card." };
  if (card.bloomed) return { ok: false, error: "That flower has already bloomed." };
  if (card.revealed[giver]) return { ok: false, error: "That card was already picked for your partner." };

  card.revealed[giver] = true;
  state.guessesMade += 1;
  if (state.guessesLeft !== null) state.guessesLeft -= 1;
  const kind = card.key[giver];
  state.log.push({ type: "reveal", day: state.day, index, word: card.word, side: giver, kind });

  switch (kind) {
    case "flower":
      card.bloomed = true;
      if (totalFlowersLeft(state) === 0) {
        win(state);
      } else if (flowersLeftFor(state, giver) === 0 || state.guessesLeft === 0) {
        endDay(state);
      }
      break;
    case "weed":
      endDay(state);
      break;
    case "amanita":
      state.hitPoints = Math.max(0, state.hitPoints - state.rules.amanitaDamage);
      if (state.hitPoints === 0) lose(state, "amanita");
      else endDay(state);
      break;
  }
  return { ok: true, value: state };
}

/** In sudden death a pick looks for the partner's flowers; any miss loses. */
function suddenDeathPick(state: GameState, seat: Seat, index: number): Result<GameState> {
  const side = partnerOf(seat);
  if (flowersLeftFor(state, side) === 0) {
    return { ok: false, error: "All of your partner's flowers have bloomed; they pick the rest." };
  }
  const card = state.cards[index];
  if (!card) return { ok: false, error: "There is no such card." };
  if (card.bloomed) return { ok: false, error: "That flower has already bloomed." };
  if (card.revealed[side]) return { ok: false, error: "That card was already picked for your partner." };

  card.revealed[side] = true;
  const kind = card.key[side];
  state.log.push({ type: "reveal", day: state.day, index, word: card.word, side, kind });
  if (kind === "flower") {
    card.bloomed = true;
    if (totalFlowersLeft(state) === 0) win(state);
  } else {
    lose(state, kind === "amanita" ? "amanita" : "suddenDeath");
  }
  return { ok: true, value: state };
}

function endGuessing(state: GameState, seat: Seat): Result<GameState> {
  if (state.phase !== "guess" || state.clueGiver === null) {
    return { ok: false, error: "It is not time to pick." };
  }
  if (seat === state.clueGiver) return { ok: false, error: "You gave this clue; your partner picks." };
  if (state.guessesMade === 0) {
    return { ok: false, error: "Pick at least one card before stopping." };
  }
  state.log.push({ type: "endGuessing", day: state.day, by: seat });
  endDay(state);
  return { ok: true, value: state };
}

/**
 * Ends the turn. The Gardeners take turns giving clues, except that someone
 * whose flowers have all bloomed has nothing left to clue: their partner then
 * gives every remaining clue.
 */
function endDay(state: GameState): void {
  if (state.day >= state.rules.days) {
    if (state.rules.suddenDeath) startSuddenDeath(state);
    else lose(state, "outOfDays");
    return;
  }
  const giver = state.clueGiver as Seat;
  const guesser = partnerOf(giver);
  state.day += 1;
  state.phase = "clue";
  state.clueGiver = flowersLeftFor(state, guesser) > 0 ? guesser : giver;
  state.clue = null;
  state.guessesLeft = 0;
  state.guessesMade = 0;
}

function startSuddenDeath(state: GameState): void {
  state.phase = "suddenDeath";
  state.clueGiver = null;
  state.clue = null;
  state.guessesLeft = 0;
  state.guessesMade = 0;
  state.log.push({ type: "suddenDeath", day: state.day });
}

function win(state: GameState): void {
  state.phase = "won";
  state.clue = null;
  state.guessesLeft = 0;
  state.log.push({ type: "won", day: state.day, daysLeft: state.rules.days - state.day });
}

function lose(state: GameState, reason: LossReason): void {
  state.phase = "lost";
  state.lossReason = reason;
  state.clue = null;
  state.guessesLeft = 0;
  state.log.push({ type: "lost", day: state.day, reason });
}
