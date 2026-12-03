import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { canPickCard, type GameView, normalizeWord, problemText, validateClue } from "@clueflower/shared";
import { z } from "zod";
import type { ModelChoice } from "../env.js";
import { clueGiverPrompt, SYSTEM_PROMPT, seekerPrompt } from "./prompts.js";
import type { AiClue, AiGardener } from "./types.js";

const ClueAnswer = z.object({
  clue: z.string(),
  /** Your own flowers the clue points to; the clue's number is how many. */
  targets: z.array(z.string()),
});

/** Maps target words to the AI's own flowers still in play, or explains what is wrong. */
function matchTargets(view: GameView, words: string[]): { targets: number[] } | { error: string } {
  const targets: number[] = [];
  for (const word of words) {
    const index = view.cards.findIndex((c) => normalizeWord(c.word) === normalizeWord(word));
    const card = view.cards[index];
    if (!card || card.bloomed || card.yours !== "flower") {
      return { error: `"${word}" is not one of your flowers still in play. Targets must be copied exactly from your flowers list.` };
    }
    if (!targets.includes(index)) targets.push(index);
  }
  if (targets.length === 0) return { error: "List at least one target flower." };
  return { targets };
}

const GuessAnswer = z.object({
  guesses: z.array(z.string()),
});

/**
 * Models that accept server-side refusal fallbacks. Others (such as Claude
 * Haiku 5.5) must not be sent the parameter; a refusal there falls back to
 * the practice bot instead.
 */
const SERVER_FALLBACK_MODELS = new Set([
  "claude-fable-5-2",
  "claude-fable-5-1",
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-sonnet-5-5",
]);

export interface ClaudeGardenerOptions {
  apiKey: string;
  /** Model and effort for giving clues. */
  clue: ModelChoice;
  /** Model and effort for picking cards. */
  seeker: ModelChoice;
  /** Runs before every API request; throw (e.g. AiLimitError) to stop it. */
  beforeRequest?: () => Promise<void>;
  client?: Anthropic;
}

/**
 * Claude as the partner Gardener. Runs on the server only: the API key is a
 * Worker secret and never reaches a browser.
 */
export function createClaudeGardener(options: ClaudeGardenerOptions): AiGardener {
  const client = options.client ?? new Anthropic({ apiKey: options.apiKey, timeout: 90_000 });

  async function ask<T extends z.ZodType>(
    choice: ModelChoice,
    schema: T,
    messages: Anthropic.Beta.BetaMessageParam[],
  ) {
    await options.beforeRequest?.();
    const response = await client.beta.messages.parse({
      model: choice.model,
      max_tokens: 16_000,
      // If a safety classifier ever declines, models that support it retry on
      // another model instead of leaving the game stuck.
      ...(SERVER_FALLBACK_MODELS.has(choice.model)
        ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
        : {}),
      output_config: { effort: choice.effort, format: betaZodOutputFormat(schema) },
      system: SYSTEM_PROMPT,
      messages,
    });
    if (response.stop_reason === "refusal") {
      throw new Error("Claude declined to play this turn.");
    }
    if (response.parsed_output == null) {
      throw new Error(`Claude returned no usable answer (stop reason: ${response.stop_reason}).`);
    }
    return { answer: response.parsed_output as z.infer<T>, content: response.content };
  }

  return {
    kind: "claude",

    async giveClue(view: GameView): Promise<AiClue> {
      const messages: Anthropic.Beta.BetaMessageParam[] = [
        { role: "user", content: clueGiverPrompt(view) },
      ];
      // One retry with the rule it broke, then give up (the caller falls back).
      for (let attempt = 0; attempt < 2; attempt++) {
        const { answer, content } = await ask(options.clue, ClueAnswer, messages);
        const word = answer.clue.trim();
        const matched = matchTargets(view, answer.targets);
        const problem =
          "error" in matched
            ? matched.error
            : validateClue(view.cards, view.yourFlowersLeft, { word, count: matched.targets.length });
        if (problem === null && "targets" in matched) {
          console.log(`[ai] clue "${word}" ${matched.targets.length} → ${answer.targets.join(", ")}`);
          return { word, targets: matched.targets };
        }
        const reason = typeof problem === "string" ? problem : problemText(problem!, "en");
        messages.push(
          { role: "assistant", content },
          { role: "user", content: `That clue is not allowed: ${reason} Give a different clue.` },
        );
      }
      throw new Error("Claude could not find a legal clue.");
    },

    async chooseGuesses(view: GameView): Promise<number[]> {
      const { answer } = await ask(options.seeker, GuessAnswer, [
        { role: "user", content: seekerPrompt(view) },
      ]);
      const indexes: number[] = [];
      for (const word of answer.guesses) {
        const index = view.cards.findIndex(
          (c, i) => canPickCard(view, i) && normalizeWord(c.word) === normalizeWord(word),
        );
        if (index >= 0 && !indexes.includes(index)) indexes.push(index);
      }
      if (indexes.length === 0) throw new Error("Claude picked no card on the board.");
      if (view.phase === "suddenDeath") return indexes.slice(0, view.partnerFlowersLeft);
      return view.guessesLeft === null ? indexes : indexes.slice(0, view.guessesLeft);
    },
  };
}
