import { canPickCard, type GameView, type Language, type Rng, validateClue } from "@clueflower/shared";
import type { AiClue, AiGardener } from "./types.js";

const CLUE_WORDS: Record<Language, string[]> = {
  en: ["garden", "bloom", "petal", "sprout", "meadow", "blossom", "seedling", "orchard"],
  fr: ["jardin", "pétale", "bourgeon", "prairie", "verger", "semis", "bouquet", "potager"],
};

/**
 * A rule-abiding but clueless partner, used when no API key is set and as a
 * safety net when the Claude API fails. Good enough to test the game loop.
 */
export function createPracticeBot(rng: Rng = Math.random): AiGardener {
  return {
    kind: "practice",
    async giveClue(view: GameView): Promise<AiClue> {
      const target = view.cards.findIndex((c) => c.yours === "flower" && !c.bloomed);
      for (const word of CLUE_WORDS[view.language]) {
        if (target >= 0 && validateClue(view.cards, view.yourFlowersLeft, { word, count: 1 }) === null) {
          return { word, targets: [target] };
        }
      }
      throw new Error("The practice bot found no legal clue.");
    },
    async chooseGuesses(view: GameView): Promise<number[]> {
      const open = view.cards.flatMap((_, i) => (canPickCard(view, i) ? [i] : []));
      const pick = open[Math.floor(rng() * open.length)];
      if (pick === undefined) throw new Error("No card left to pick.");
      return [pick];
    },
  };
}
