import { type Clue, DEFAULT_RULES, type GameView, seededRng } from "@clueflower/shared";
import { describe, expect, it, vi } from "vitest";
import { AiLimitError, describeAiError } from "./ai/errors.js";
import { createPracticeBot } from "./ai/practiceBot.js";
import type { AiGardener } from "./ai/types.js";
import { newRoomState, RoomLogic } from "./room.js";

const firstHidden = async (view: GameView) => [view.cards.findIndex((c) => !c.revealed)];

function room(mode: "solo" | "duo", role: "clueGiver" | "seeker", ai: Partial<AiGardener> = {}) {
  const gardener: AiGardener = {
    kind: "claude",
    giveClue: async (): Promise<Clue> => ({ word: "zzzyx", count: 1 }),
    chooseGuesses: firstHidden,
    ...ai,
  };
  const onChange = vi.fn();
  const state = newRoomState("ABCD", { mode, role, playerId: "alice-123" }, DEFAULT_RULES, seededRng(7));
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
    const { logic, state } = room("duo", "clueGiver");
    expect(logic.join("alice-123")).toEqual({ ok: true, value: "clueGiver" });
    expect(state.game).toBeNull();
    expect(logic.join("bob-45678")).toEqual({ ok: true, value: "seeker" });
    expect(state.game).not.toBeNull();
    expect(logic.join("carol-999").ok).toBe(false);
  });

  it("gives a returning player their old seat", () => {
    const { logic } = room("duo", "seeker");
    logic.join("bob-45678");
    expect(logic.join("alice-123")).toEqual({ ok: true, value: "seeker" });
  });

  it("only lets each role make its own moves", () => {
    const { logic } = room("duo", "clueGiver");
    logic.join("bob-45678");
    expect(logic.act("bob-45678", { type: "giveClue", word: "zzzyx", count: 1 }).ok).toBe(false);
    expect(logic.act("alice-123", { type: "giveClue", word: "zzzyx", count: 1 }).ok).toBe(true);
    expect(logic.act("mallory-1", { type: "guess", index: 0 }).ok).toBe(false);
  });

  it("never sends hidden kinds to the Seeker", () => {
    const { logic } = room("duo", "clueGiver");
    logic.join("bob-45678");
    expect(logic.viewFor("seeker").game?.cards.every((c) => c.kind === null)).toBe(true);
    expect(logic.viewFor("clueGiver").game?.cards.every((c) => c.kind !== null)).toBe(true);
  });

  it("lets the AI give a clue in Solo when the human seeks", async () => {
    const giveClue = vi.fn(async () => ({ word: "zzzyx", count: 2 }));
    const { logic, state } = room("solo", "seeker", { giveClue });
    logic.join("alice-123");
    await logic.runAiTurn();
    expect(giveClue).toHaveBeenCalledOnce();
    expect(state.game?.clue).toEqual({ word: "zzzyx", count: 2 });
  });

  it("lets the AI guess in Solo after the human's clue", async () => {
    const { logic, state } = room("solo", "clueGiver");
    logic.join("alice-123");
    logic.act("alice-123", { type: "giveClue", word: "zzzyx", count: 1 });
    await flush();
    expect(state.game?.cards.some((c) => c.revealed)).toBe(true);
    expect(state.game?.phase).not.toBe("guess");
  });

  it("falls back to the practice bot and tells the players why", async () => {
    const giveClue = vi.fn(async (): Promise<Clue> => {
      throw new AiLimitError("Claude has helped as many gardens as it can today.");
    });
    const { logic, state } = room("solo", "seeker", { giveClue });
    logic.join("alice-123");
    await logic.runAiTurn();
    expect(state.game?.phase).toBe("guess");
    expect(logic.viewFor("seeker").ai?.error).toMatch(/as many gardens/);
  });

  it("swaps roles on a rematch", () => {
    const { logic, state } = room("duo", "clueGiver");
    logic.join("bob-45678");
    state.game!.phase = "lost";
    expect(logic.rematch("alice-123").ok).toBe(true);
    expect(state.seats.seeker.playerId).toBe("alice-123");
    expect(state.seats.clueGiver.playerId).toBe("bob-45678");
    expect(state.gameNumber).toBe(2);
  });

  it("refuses a rematch while the game runs", () => {
    const { logic } = room("duo", "clueGiver");
    logic.join("bob-45678");
    expect(logic.rematch("alice-123").ok).toBe(false);
  });
});
