import { type Clue, type GameView, type Rng, validateClue } from "@clueflower/shared";
import type { AiGardener } from "./types.js";

const CLUE_WORDS = ["garden", "bloom", "petal", "sprout", "meadow", "blossom", "seedling", "orchard"];

/**
 * A rule-abiding but clueless partner, used when no API key is set and as a
 * safety net when the Claude API fails. Good enough to test the game loop.
 */
export function createPracticeBot(rng: Rng = Math.random): AiGardener {
  return {
    kind: "practice",
    async giveClue(view: GameView): Promise<Clue> {
      for (const word of CLUE_WORDS) {
        const clue = { word, count: 1 };
        if (validateClue(view, clue) === null) return clue;
      }
      throw new Error("The practice bot found no legal clue.");
    },
    async chooseGuesses(view: GameView): Promise<number[]> {
      const hidden = view.cards.flatMap((c, i) => (c.revealed ? [] : [i]));
      const pick = hidden[Math.floor(rng() * hidden.length)];
      if (pick === undefined) throw new Error("No card left to pick.");
      return [pick];
    },
  };
}
