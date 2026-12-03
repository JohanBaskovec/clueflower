import { type Clue, DEFAULT_RULES, type GameView, type Language, seededRng, WORDS } from "@clueflower/shared";
import { describe, expect, it, vi } from "vitest";
import { AiLimitError, describeAiError } from "./ai/errors.js";
import { createPracticeBot } from "./ai/practiceBot.js";
import type { AiGardener } from "./ai/types.js";
import { newRoomState, RoomLogic } from "./room.js";

const firstOpen = async (view: GameView) => [view.cards.findIndex((c) => !c.bloomed && !c.pickedForThem)];
const CLUE = { type: "giveClue", word: "zzzyx", count: 1 } as const;

function room(mode: "solo" | "duo", ai: Partial<AiGardener> = {}, language: Language = "en") {
  const gardener: AiGardener = {
    kind: "claude",
    giveClue: async (): Promise<Clue> => ({ word: "zzzyx", count: 1 }),
    chooseGuesses: firstOpen,
    ...ai,
  };
  const onChange = vi.fn();
  const state = newRoomState("ABCD", { mode, language, playerId: "alice-123" }, DEFAULT_RULES, seededRng(7));
  const logic = new RoomLogic(state, {
    ai: gardener,
    fallbackAi: createPracticeBot(seededRng(3)),
    onChange,
    isConnected: () => true,
    describeError: describeAiError,
    rng: seededRng(9),
    aiPickDelayMs: 0,
  });
  return { logic, state, onChange };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("RoomLogic", () => {
  it("waits for the second Gardener in Duo, then deals", () => {
    const { logic, state } = room("duo");
    expect(logic.join("alice-123")).toEqual({ ok: true, value: "a" });
    expect(state.game).toBeNull();
    expect(logic.join("bob-45678")).toEqual({ ok: true, value: "b" });
    expect(state.game).not.toBeNull();
    expect(logic.join("carol-999").ok).toBe(false);
  });

  it("gives a returning player their old seat", () => {
    const { logic } = room("duo");
    logic.join("bob-45678");
    expect(logic.join("alice-123")).toEqual({ ok: true, value: "a" });
  });

  it("lets whoever has a clue start, then only the partner picks", () => {
    const { logic } = room("duo");
    logic.join("bob-45678");
    expect(logic.act("bob-45678", CLUE).ok).toBe(true);
    expect(logic.act("alice-123", CLUE).ok).toBe(false);
    expect(logic.act("bob-45678", { type: "guess", index: 0 }).ok).toBe(false);
    expect(logic.act("mallory-1", { type: "guess", index: 0 }).ok).toBe(false);
  });

  it("sends each Gardener only their own side of the key", () => {
    const { logic, state } = room("duo");
    logic.join("bob-45678");
    for (const seat of ["a", "b"] as const) {
      const view = logic.viewFor(seat).game!;
      expect(view.cards.map((c) => c.yours)).toEqual(state.game!.cards.map((c) => c.key[seat]));
      expect(view.cards.every((c) => c.theirs === null)).toBe(true);
    }
  });

  it("lets the human start in Solo: the AI waits on day 1", async () => {
    const giveClue = vi.fn(async () => ({ word: "zzzyx", count: 1 }));
    const { logic, state } = room("solo", { giveClue });
    logic.join("alice-123");
    await logic.runAiTurn();
    expect(giveClue).not.toHaveBeenCalled();
    expect(state.game?.phase).toBe("clue");
  });

  it("lets the AI give the first clue when the human hands it over", async () => {
    const giveClue = vi.fn(async () => ({ word: "zzzyx", count: 2 }));
    const { logic, state } = room("solo", { giveClue });
    logic.join("alice-123");
    expect(logic.act("alice-123", { type: "pass" }).ok).toBe(true);
    await flush();
    expect(giveClue).toHaveBeenCalledOnce();
    expect(state.game).toMatchObject({ phase: "guess", clueGiver: "b", clue: { word: "zzzyx", count: 2 } });
  });

  it("lets the AI pick after the human's clue, then give the next clue", async () => {
    const giveClue = vi.fn(async () => ({ word: "zzzyx", count: 1 }));
    let weedForA = -1;
    const { logic, state } = room("solo", { giveClue, chooseGuesses: async () => [weedForA] });
    logic.join("alice-123");
    weedForA = state.game!.cards.findIndex((c) => c.key.a === "weed");
    logic.act("alice-123", CLUE);
    await flush();
    expect(state.game?.cards[weedForA]?.revealed.a).toBe(true);
    expect(state.game).toMatchObject({ day: 2, phase: "guess", clueGiver: "b" });
    expect(giveClue).toHaveBeenCalledOnce();
  });

  it("lets the AI pick its partner's flowers by itself in sudden death", async () => {
    let flowersForA: number[] = [];
    const chooseGuesses = vi.fn(async () => flowersForA);
    const { logic, state } = room("solo", { chooseGuesses });
    logic.join("alice-123");
    Object.assign(state.game!, { phase: "suddenDeath", day: 9, clueGiver: null });
    flowersForA = state.game!.cards.flatMap((c, i) => (c.key.a === "flower" ? [i] : []));
    await logic.runAiTurn();
    expect(state.game!.cards.filter((c) => c.key.a === "flower").every((c) => c.bloomed)).toBe(true);
    expect(state.game!.phase).toBe("suddenDeath");
    expect(chooseGuesses).toHaveBeenCalledOnce();
    // The human finds the AI's last flowers and the garden is won.
    for (const [i, c] of state.game!.cards.entries()) {
      if (c.key.b === "flower" && !c.bloomed) logic.act("alice-123", { type: "guess", index: i });
    }
    expect(state.game!.phase).toBe("won");
  });

  it("falls back to the practice bot and tells the players why", async () => {
    const giveClue = vi.fn(async (): Promise<Clue> => {
      throw new AiLimitError("aiDailyBudget");
    });
    const { logic, state } = room("solo", { giveClue });
    logic.join("alice-123");
    logic.act("alice-123", { type: "pass" });
    await flush();
    expect(state.game?.phase).toBe("guess");
    expect(logic.viewFor("a").ai?.error).toEqual({ code: "aiDailyBudget" });
  });

  it("deals a new game on a rematch", () => {
    const { logic, state } = room("duo");
    logic.join("bob-45678");
    state.game!.phase = "lost";
    expect(logic.rematch("alice-123").ok).toBe(true);
    expect(state.game).toMatchObject({ phase: "clue", day: 1, clueGiver: null });
    expect(state.gameNumber).toBe(2);
  });

  it("deals every game of a French room in French, rematches included", () => {
    const { logic, state } = room("duo", {}, "fr");
    logic.join("bob-45678");
    expect(logic.viewFor("a").language).toBe("fr");
    expect(state.game!.cards.every((c) => WORDS.fr.includes(c.word))).toBe(true);
    state.game!.phase = "lost";
    logic.rematch("bob-45678");
    expect(state.game!.language).toBe("fr");
    expect(state.game!.cards.every((c) => WORDS.fr.includes(c.word))).toBe(true);
  });

  it("lets the practice bot give French clues in a French room", async () => {
    const bot = createPracticeBot(seededRng(1));
    const { logic, state } = room("solo", { giveClue: bot.giveClue }, "fr");
    logic.join("alice-123");
    logic.act("alice-123", { type: "pass" });
    await flush();
    expect(state.game!.clue?.word).toBe("jardin");
  });

  it("reports refused moves as codes", () => {
    const { logic } = room("duo");
    logic.join("bob-45678");
    logic.act("bob-45678", CLUE);
    expect(logic.act("bob-45678", { type: "guess", index: 0 })).toEqual({ ok: false, error: { code: "ownClue" } });
  });

  it("refuses a rematch while the game runs", () => {
    const { logic } = room("duo");
    logic.join("bob-45678");
    expect(logic.rematch("alice-123").ok).toBe(false);
  });
});
