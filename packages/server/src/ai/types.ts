import type { GameView } from "@clueflower/shared";

/** A clue and the AI's own flowers it points to (card indexes); the number is their count. */
export interface AiClue {
  word: string;
  targets: number[];
}

/**
 * The AI partner in Solo mode. It only ever receives its own Gardener's view:
 * its side of the key, never the human's.
 */
export interface AiGardener {
  readonly kind: "claude" | "practice";
  /** Called when the AI gives today's clue. */
  giveClue(view: GameView): Promise<AiClue>;
  /**
   * Called when the AI picks cards: for its partner's clue, or in sudden
   * death (no clue) for its partner's remaining flowers. Returns card indexes, best first.
   */
  chooseGuesses(view: GameView): Promise<number[]>;
}
