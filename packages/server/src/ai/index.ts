import type { Settings } from "../env.js";
import { createClaudeGardener } from "./claudeGardener.js";
import { createPracticeBot } from "./practiceBot.js";
import type { AiGardener } from "./types.js";

export type { AiGardener } from "./types.js";
export { AiLimitError, describeAiError } from "./errors.js";
export { createPracticeBot } from "./practiceBot.js";

export function createAiGardener(settings: Settings, beforeRequest?: () => Promise<void>): AiGardener {
  if (settings.aiMode === "claude" && settings.apiKey) {
    return createClaudeGardener({
      apiKey: settings.apiKey,
      model: settings.model,
      effort: settings.effort,
      beforeRequest,
    });
  }
  return createPracticeBot();
}
