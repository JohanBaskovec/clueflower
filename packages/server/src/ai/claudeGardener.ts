import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { type Clue, type GameView, normalizeWord, validateClue } from "@clueflower/shared";
import { z } from "zod";
import type { Effort } from "../env.js";
import { clueGiverPrompt, SYSTEM_PROMPT, seekerPrompt } from "./prompts.js";
import type { AiGardener } from "./types.js";

const ClueAnswer = z.object({
  clue: z.string(),
  count: z.number().int(),
  targets: z.array(z.string()),
});

const GuessAnswer = z.object({
  guesses: z.array(z.string()),
});

export interface ClaudeGardenerOptions {
  apiKey: string;
  model: string;
  effort: Effort;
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

  async function ask<T extends z.ZodType>(schema: T, messages: Anthropic.Beta.BetaMessageParam[]) {
    await options.beforeRequest?.();
    const response = await client.beta.messages.parse({
      model: options.model,
      max_tokens: 16_000,
      // If a safety classifier ever declines, the API retries on another model
      // instead of leaving the game stuck.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: options.effort, format: betaZodOutputFormat(schema) },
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

    async giveClue(view: GameView): Promise<Clue> {
      const messages: Anthropic.Beta.BetaMessageParam[] = [
        { role: "user", content: clueGiverPrompt(view) },
      ];
      // One retry with the rule it broke, then give up (the caller falls back).
      for (let attempt = 0; attempt < 2; attempt++) {
        const { answer, content } = await ask(ClueAnswer, messages);
        const clue = { word: answer.clue.trim(), count: answer.count };
        const error = validateClue(view, clue);
        if (error === null) {
          console.log(`[ai] clue "${clue.word}" ${clue.count} → ${answer.targets.join(", ")}`);
          return clue;
        }
        messages.push(
          { role: "assistant", content },
          { role: "user", content: `That clue is not allowed: ${error} Give a different clue.` },
        );
      }
      throw new Error("Claude could not find a legal clue.");
    },

    async chooseGuesses(view: GameView): Promise<number[]> {
      const { answer } = await ask(GuessAnswer, [{ role: "user", content: seekerPrompt(view) }]);
      const indexes: number[] = [];
      for (const word of answer.guesses) {
        const index = view.cards.findIndex(
          (c) => !c.revealed && normalizeWord(c.word) === normalizeWord(word),
        );
        if (index >= 0 && !indexes.includes(index)) indexes.push(index);
      }
      if (indexes.length === 0) throw new Error("Claude picked no card on the board.");
      return indexes.slice(0, view.guessesLeft);
    },
  };
}
