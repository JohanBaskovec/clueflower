import type { Clue, GameView } from "@clueflower/shared";

/** The AI partner in Solo mode. It only ever receives its own role's view. */
export interface AiGardener {
  readonly kind: "claude" | "practice";
  /** Called with the Clue Giver's view while the phase is "clue". */
  giveClue(view: GameView): Promise<Clue>;
  /** Called with the Seeker's view while the phase is "guess". Returns card indexes, best first. */
  chooseGuesses(view: GameView): Promise<number[]>;
}
