import Anthropic from "@anthropic-ai/sdk";
import { type Problem, problem } from "@clueflower/shared";

/** Thrown before a Claude request when an app-side budget is used up. */
export class AiLimitError extends Error {
  override name = "AiLimitError";
  constructor(readonly code: "aiRoomBudget" | "aiDailyBudget") {
    super(code);
  }
}

/** Turns an AI failure into a short notice for the players (shown in their interface language). */
export function describeAiError(error: unknown): Problem {
  if (error instanceof AiLimitError) return problem(error.code);
  if (error instanceof Anthropic.AuthenticationError) return problem("aiKeyRejected");
  if (error instanceof Anthropic.RateLimitError) return problem("aiRateLimited");
  if (error instanceof Anthropic.BadRequestError) return problem("aiRequestRefused");
  return problem("aiFailed");
}
