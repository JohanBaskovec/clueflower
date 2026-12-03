/**
 * Every tunable number of the game. Variants are new values here,
 * not new code paths. See the design doc, "Rules engine and variants".
 */
export interface RulesConfig {
  /** Cards on the board. */
  cardCount: number;
  /** Flower cards (the Gardeners' targets). */
  flowers: number;
  /** Amanita muscaria cards. */
  amanitas: number;
  /** Turns ("days") in a season. */
  days: number;
  /** Guesses allowed beyond the clue's number. */
  extraGuesses: number;
  /** Gardener health at the start of a game. */
  hitPoints: number;
  /** Health lost each time an Amanita is picked. */
  amanitaDamage: number;
}

export const DEFAULT_RULES: RulesConfig = {
  cardCount: 25,
  flowers: 9,
  amanitas: 1,
  days: 6,
  extraGuesses: 1,
  hitPoints: 1,
  amanitaDamage: 1,
};

export function weedCount(rules: RulesConfig): number {
  return rules.cardCount - rules.flowers - rules.amanitas;
}

/** Returns an error message, or null when the config is playable. */
export function validateRules(rules: RulesConfig): string | null {
  for (const [key, value] of Object.entries(rules)) {
    if (!Number.isInteger(value) || value < 0) {
      return `${key} must be a non-negative integer`;
    }
  }
  if (rules.flowers < 1) return "flowers must be at least 1";
  if (rules.days < 1) return "days must be at least 1";
  if (rules.hitPoints < 1) return "hitPoints must be at least 1";
  if (weedCount(rules) < 0) {
    return "flowers + amanitas cannot exceed cardCount";
  }
  return null;
}
