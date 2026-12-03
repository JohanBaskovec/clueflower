import type { RulesConfig } from "./rules.js";

export type CardKind = "flower" | "weed" | "amanita";

/** The Clue Giver sees the key; the Seeker sees only the words. */
export type Role = "clueGiver" | "seeker";

export interface Card {
  word: string;
  kind: CardKind;
  revealed: boolean;
}

export interface Clue {
  word: string;
  count: number;
}

export type Phase = "clue" | "guess" | "won" | "lost";

export type LossReason = "amanita" | "outOfDays";

export type GameEvent =
  | { type: "clue"; day: number; clue: Clue }
  | { type: "reveal"; day: number; index: number; word: string; kind: CardKind }
  | { type: "endGuessing"; day: number }
  | { type: "won"; day: number; daysLeft: number }
  | { type: "lost"; day: number; reason: LossReason };

export interface GameState {
  rules: RulesConfig;
  cards: Card[];
  phase: Phase;
  /** Current day, starting at 1. */
  day: number;
  hitPoints: number;
  clue: Clue | null;
  /** Guesses the Seeker may still make this turn. */
  guessesLeft: number;
  /** Guesses made so far this turn (the Seeker must make at least one). */
  guessesMade: number;
  lossReason: LossReason | null;
  log: GameEvent[];
}

export type Action =
  | { type: "giveClue"; word: string; count: number }
  | { type: "guess"; index: number }
  | { type: "endGuessing" };

/** Which role may perform each action. */
export const ACTION_ROLE: Record<Action["type"], Role> = {
  giveClue: "clueGiver",
  guess: "seeker",
  endGuessing: "seeker",
};

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
