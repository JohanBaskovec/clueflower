import Anthropic from "@anthropic-ai/sdk";

/** Thrown before a Claude request when an app-side budget is used up. */
export class AiLimitError extends Error {
  override name = "AiLimitError";
}

/** Turns an AI failure into a short message for the players. */
export function describeAiError(error: unknown): string {
  if (error instanceof AiLimitError) return error.message;
  if (error instanceof Anthropic.AuthenticationError) {
    return "The Claude API key was rejected, so the practice bot stepped in.";
  }
  if (error instanceof Anthropic.RateLimitError) {
    return "Claude is over its usage limits right now, so the practice bot stepped in.";
  }
  if (error instanceof Anthropic.BadRequestError) {
    return "The Claude API refused the request (the monthly spend limit may be reached), so the practice bot stepped in.";
  }
  return "Claude could not play this move, so the practice bot stepped in.";
}
