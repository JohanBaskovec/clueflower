export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

const EFFORTS: readonly Effort[] = ["low", "medium", "high", "xhigh", "max"];

function readEffort(value: string | undefined): Effort {
  return EFFORTS.includes(value as Effort) ? (value as Effort) : "medium";
}

export const config = {
  port: Number(process.env.PORT ?? 3001),
  /** Origins allowed to open a socket (the Vite dev server by default). */
  clientOrigins: (process.env.CLIENT_ORIGIN ?? "http://localhost:5173").split(","),
  ai: {
    /** "claude" when an API key is present, unless forced with CLUEFLOWER_AI. */
    kind:
      process.env.CLUEFLOWER_AI === "practice" || process.env.CLUEFLOWER_AI === "claude"
        ? process.env.CLUEFLOWER_AI
        : process.env.ANTHROPIC_API_KEY
          ? "claude"
          : "practice",
    model: process.env.CLUEFLOWER_AI_MODEL ?? "claude-opus-5-5",
    effort: readEffort(process.env.CLUEFLOWER_AI_EFFORT),
  },
} as const;
