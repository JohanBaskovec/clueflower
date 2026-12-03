import type { Clue, GameView, RoomView } from "@clueflower/shared";
import { describe, expect, it, vi } from "vitest";
import type { AiGardener } from "./ai/index.js";
import { RoomManager, type Room } from "./rooms.js";

function setup(ai?: Partial<AiGardener>) {
  const gardener: AiGardener = {
    kind: "practice",
    giveClue: async (): Promise<Clue> => ({ word: "zzzyx", count: 1 }),
    chooseGuesses: async (view: GameView) => [view.cards.findIndex((c) => !c.revealed)],
    ...ai,
  };
  const changes: Room[] = [];
  const manager = new RoomManager({ ai: gardener, onChange: (r) => changes.push(r), aiPickDelayMs: 0 });
  return { manager, changes, gardener };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("RoomManager", () => {
  it("waits for the second Gardener in Duo, then deals", () => {
    const { manager } = setup();
    const created = manager.createRoom({ mode: "duo", role: "clueGiver", playerId: "alice" });
    if (!created.ok) throw new Error(created.error);
    const room = created.value;
    manager.join(room.id, "alice", "s1");
    expect(room.game).toBeNull();

    const joined = manager.join(room.id, "bob", "s2");
    expect(joined.ok && joined.value.role).toBe("seeker");
    expect(room.game).not.toBeNull();
    expect(manager.join(room.id, "carol", "s3").ok).toBe(false);
  });

  it("gives a returning player their old seat", () => {
    const { manager } = setup();
    const created = manager.createRoom({ mode: "duo", role: "seeker", playerId: "alice" });
    if (!created.ok) throw new Error(created.error);
    manager.join(created.value.id, "alice", "s1");
    manager.leave(created.value.id, "s1");
    const back = manager.join(created.value.id, "alice", "s9");
    expect(back.ok && back.value.role).toBe("seeker");
  });

  it("only lets each role make its own moves", () => {
    const { manager } = setup();
    const created = manager.createRoom({ mode: "duo", role: "clueGiver", playerId: "alice" });
    if (!created.ok) throw new Error(created.error);
    manager.join(created.value.id, "bob", "s2");
    expect(manager.act(created.value.id, "bob", { type: "giveClue", word: "zzzyx", count: 1 }).ok).toBe(false);
    expect(manager.act(created.value.id, "alice", { type: "giveClue", word: "zzzyx", count: 1 }).ok).toBe(true);
  });

  it("never sends hidden kinds to the Seeker", () => {
    const { manager } = setup();
    const created = manager.createRoom({ mode: "duo", role: "clueGiver", playerId: "alice" });
    if (!created.ok) throw new Error(created.error);
    manager.join(created.value.id, "bob", "s2");
    const seekerView: RoomView = manager.roomViewFor(created.value, "seeker");
    expect(seekerView.game?.cards.every((c) => c.kind === null)).toBe(true);
  });

  it("lets the AI give a clue in Solo when the human seeks", async () => {
    const giveClue = vi.fn(async () => ({ word: "zzzyx", count: 2 }));
    const { manager } = setup({ giveClue });
    const created = manager.createRoom({ mode: "solo", role: "seeker", playerId: "alice" });
    if (!created.ok) throw new Error(created.error);
    await flush();
    expect(giveClue).toHaveBeenCalledOnce();
    expect(created.value.game?.phase).toBe("guess");
    expect(created.value.game?.clue).toEqual({ word: "zzzyx", count: 2 });
  });

  it("lets the AI guess in Solo after the human's clue", async () => {
    const { manager } = setup();
    const created = manager.createRoom({ mode: "solo", role: "clueGiver", playerId: "alice" });
    if (!created.ok) throw new Error(created.error);
    manager.act(created.value.id, "alice", { type: "giveClue", word: "zzzyx", count: 1 });
    await flush();
    const game = created.value.game!;
    expect(game.cards.some((c) => c.revealed)).toBe(true);
    expect(game.phase === "clue" || game.phase === "lost" || game.phase === "won").toBe(true);
  });

  it("swaps roles on a rematch", async () => {
    const { manager } = setup();
    const created = manager.createRoom({ mode: "duo", role: "clueGiver", playerId: "alice" });
    if (!created.ok) throw new Error(created.error);
    const room = created.value;
    manager.join(room.id, "bob", "s2");
    room.game!.phase = "lost";
    expect(manager.rematch(room.id, "alice").ok).toBe(true);
    expect(room.seats.seeker.playerId).toBe("alice");
    expect(room.seats.clueGiver.playerId).toBe("bob");
    expect(room.gameNumber).toBe(2);
  });
});
