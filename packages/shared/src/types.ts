import type { Language } from "./language.js";
import type { Problem } from "./problems.js";
import type { RulesConfig } from "./rules.js";

export type CardKind = "flower" | "weed" | "amanita";

/**
 * The two Gardeners. Each sees only their own side of the key, which marks the
 * cards their partner must find when they give a clue.
 */
export type Seat = "a" | "b";

export const SEATS = ["a", "b"] as const;

export const partnerOf = (seat: Seat): Seat => (seat === "a" ? "b" : "a");

export interface Card {
  word: string;
  /** What the card is on each Gardener's side of the key. */
  key: Record<Seat, CardKind>;
  /**
   * revealed[s]: the card was picked while Gardener s gave the clue, so its
   * kind on s's side is known to both. A weed picked for one side stays in
   * play for the other side.
   */
  revealed: Record<Seat, boolean>;
  /** Found as a flower (on either side). Out of play. */
  bloomed: boolean;
}

export interface Clue {
  word: string;
  count: number;
}

/**
 * "suddenDeath" follows the last day when flowers are left: no more clues,
 * either Gardener may pick for their partner, and any miss loses.
 */
export type Phase = "clue" | "guess" | "suddenDeath" | "won" | "lost";

export type LossReason = "amanita" | "outOfDays" | "suddenDeath";

export type GameEvent =
  | {
      type: "clue";
      day: number;
      by: Seat;
      clue: Clue;
      /**
       * The cards the clue giver meant (their own flowers). Hidden from the
       * partner until the game ends. Missing in games saved before targets.
       */
      targets?: number[];
    }
  /** `side` is the clue giver: `kind` is the card's kind on their side of the key. */
  | { type: "reveal"; day: number; index: number; word: string; side: Seat; kind: CardKind }
  | { type: "endGuessing"; day: number; by: Seat }
  | { type: "pass"; day: number; by: Seat }
  | { type: "suddenDeath"; day: number }
  | { type: "won"; day: number; daysLeft: number }
  | { type: "lost"; day: number; reason: LossReason };

export interface GameState {
  rules: RulesConfig;
  /** Language of the words on the board and of the clues. */
  language: Language;
  cards: Card[];
  phase: Phase;
  /** Current day (turn), starting at 1. */
  day: number;
  hitPoints: number;
  /**
   * In the "clue" phase, who gives the next clue (null on day 1: whoever has
   * a good clue first). In the "guess" phase, who gave the current clue.
   * Null in sudden death.
   */
  clueGiver: Seat | null;
  clue: Clue | null;
  /** Picks the guesser may still make this turn, or null for no limit. */
  guessesLeft: number | null;
  /** Picks made so far this turn (the guesser must make at least one). */
  guessesMade: number;
  lossReason: LossReason | null;
  log: GameEvent[];
}

export type Action =
  /** The clue's number is the count of `targets`: the giver's own flowers it points to. */
  | { type: "giveClue"; word: string; targets: number[] }
  | { type: "guess"; index: number }
  | { type: "endGuessing" }
  /** Day 1 only: let the partner give the first clue. */
  | { type: "pass" };

export type Result<T> = { ok: true; value: T } | { ok: false; error: Problem };
