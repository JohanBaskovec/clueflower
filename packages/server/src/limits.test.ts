import { describe, expect, it } from "vitest";
import { readSettings } from "./env.js";
import { DailyBudget, SlidingWindow } from "./limits.js";

const HOUR = 3_600_000;

describe("SlidingWindow", () => {
  it("allows up to the limit per key within the window", () => {
    const w = new SlidingWindow();
    expect(w.tryHit("a", 2, HOUR, 0)).toBe(true);
    expect(w.tryHit("a", 2, HOUR, 1)).toBe(true);
    expect(w.tryHit("a", 2, HOUR, 2)).toBe(false);
    expect(w.tryHit("b", 2, HOUR, 2)).toBe(true);
  });

  it("frees capacity as old hits leave the window", () => {
    const w = new SlidingWindow();
    w.tryHit("a", 1, HOUR, 0);
    expect(w.tryHit("a", 1, HOUR, HOUR - 1)).toBe(false);
    expect(w.tryHit("a", 1, HOUR, HOUR)).toBe(true);
  });

  it("survives a round trip through storage", () => {
    const w = new SlidingWindow();
    w.tryHit("a", 1, HOUR, 0);
    const restored = new SlidingWindow(JSON.parse(JSON.stringify(w)));
    expect(restored.tryHit("a", 1, HOUR, 10)).toBe(false);
  });

  it("prunes idle keys", () => {
    const w = new SlidingWindow();
    w.tryHit("a", 5, HOUR, 0);
    w.prune(HOUR, 2 * HOUR);
    expect(w.toJSON()).toEqual({});
  });
});

describe("DailyBudget", () => {
  it("stops at the limit and resets the next UTC day", () => {
    const b = new DailyBudget();
    const day1 = Date.UTC(2026, 11, 3, 10);
    expect(b.tryTake(2, day1)).toBe(true);
    expect(b.tryTake(2, day1)).toBe(true);
    expect(b.tryTake(2, day1)).toBe(false);
    expect(b.tryTake(2, Date.UTC(2026, 11, 4, 0, 0, 1))).toBe(true);
  });
});

describe("readSettings", () => {
  it("uses the practice bot without a key and Claude with one", () => {
    expect(readSettings({}).aiMode).toBe("practice");
    expect(readSettings({ ANTHROPIC_API_KEY: "sk-test" }).aiMode).toBe("claude");
    expect(readSettings({ ANTHROPIC_API_KEY: "sk-test", AI_MODE: "practice" }).aiMode).toBe("practice");
  });

  it("parses limits and falls back on bad values", () => {
    const s = readSettings({ AI_MAX_CALLS_PER_DAY: "20", AI_MAX_CALLS_PER_ROOM: "lots", AI_CLUE_EFFORT: "turbo" });
    expect(s.aiMaxCallsPerDay).toBe(20);
    expect(s.aiMaxCallsPerRoom).toBe(40);
    expect(s.clue.effort).toBe("medium");
  });

  it("uses Sonnet for clues and Haiku for guesses unless overridden", () => {
    const s = readSettings({});
    expect(s.clue.model).toBe("claude-sonnet-5-5");
    expect(s.seeker.model).toBe("claude-haiku-5-5");
    expect(readSettings({ AI_SEEKER_MODEL: "claude-opus-5-5", AI_SEEKER_EFFORT: "high" }).seeker).toEqual({
      model: "claude-opus-5-5",
      effort: "high",
    });
  });
});
