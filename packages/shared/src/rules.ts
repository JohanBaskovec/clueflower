/**
 * Every tunable number of the game. Variants are new values here,
 * not new code paths. See the design doc, "Rules engine and variants".
 *
 * Each Gardener has their own side of the key. The counts below are per side,
 * and the "shared" and "flowerAmanitas" fields say how the two sides overlap.
 */
export interface RulesConfig {
  /** Cards on the board. */
  cardCount: number;
  /** Flowers on each Gardener's side of the key. */
  flowers: number;
  /** Amanitas on each Gardener's side of the key. */
  amanitas: number;
  /** Cards that are a flower on both sides. */
  sharedFlowers: number;
  /** Cards that are an Amanita on both sides. */
  sharedAmanitas: number;
  /** Per side: flowers that are an Amanita on the partner's side. */
  flowerAmanitas: number;
  /** Turns ("days") in a season. */
  days: number;
  /**
   * When the last day ends with flowers left: true starts sudden death (no
   * clues, either Gardener picks, any miss loses); false loses at once.
   */
  suddenDeath: boolean;
  /** Picks allowed beyond the clue's number, or null for no limit. */
  extraGuesses: number | null;
  /** Gardener health at the start of a game. */
  hitPoints: number;
  /** Health lost each time an Amanita is picked. */
  amanitaDamage: number;
}

export const DEFAULT_RULES: RulesConfig = {
  cardCount: 25,
  flowers: 9,
  amanitas: 3,
  sharedFlowers: 3,
  sharedAmanitas: 1,
  flowerAmanitas: 1,
  days: 9,
  suddenDeath: true,
  extraGuesses: null,
  hitPoints: 1,
  amanitaDamage: 1,
};

/** Weeds on each side of the key. */
export function weedCount(rules: RulesConfig): number {
  return rules.cardCount - rules.flowers - rules.amanitas;
}

/**
 * How many cards of each (side A, side B) combination the board holds.
 * Symmetric: both sides get the same counts.
 */
export function keyLayout(rules: RulesConfig) {
  const flowerWeed = rules.flowers - rules.sharedFlowers - rules.flowerAmanitas;
  const amanitaWeed = rules.amanitas - rules.sharedAmanitas - rules.flowerAmanitas;
  const weedWeed =
    rules.cardCount -
    rules.sharedFlowers -
    rules.sharedAmanitas -
    2 * (rules.flowerAmanitas + flowerWeed + amanitaWeed);
  return {
    flowerFlower: rules.sharedFlowers,
    amanitaAmanita: rules.sharedAmanitas,
    flowerAmanita: rules.flowerAmanitas,
    flowerWeed,
    amanitaWeed,
    weedWeed,
  };
}

/** Flowers the Gardeners must find together (each side's flowers, counted once). */
export function totalFlowers(rules: RulesConfig): number {
  return 2 * rules.flowers - rules.sharedFlowers;
}

/** Returns an error message, or null when the config is playable. */
export function validateRules(rules: RulesConfig): string | null {
  for (const [key, value] of Object.entries(rules)) {
    if ((key === "extraGuesses" && value === null) || typeof value === "boolean") continue;
    if (!Number.isInteger(value) || value < 0) {
      return `${key} must be a non-negative integer`;
    }
  }
  if (rules.flowers < 1) return "flowers must be at least 1";
  if (rules.days < 1) return "days must be at least 1";
  if (rules.hitPoints < 1) return "hitPoints must be at least 1";
  for (const [name, count] of Object.entries(keyLayout(rules))) {
    if (count < 0) return `the key does not fit: ${name} would be ${count}`;
  }
  return null;
}
