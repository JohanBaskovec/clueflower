import { config } from "../config.js";
import { createClaudeGardener } from "./claudeGardener.js";
import { createPracticeBot } from "./practiceBot.js";
import type { AiGardener } from "./types.js";

export type { AiGardener } from "./types.js";
export { createPracticeBot } from "./practiceBot.js";

export function createAiGardener(): AiGardener {
  if (config.ai.kind === "claude") {
    return createClaudeGardener({ model: config.ai.model, effort: config.ai.effort });
  }
  return createPracticeBot();
}
