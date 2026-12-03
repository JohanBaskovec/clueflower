import {
  type Action,
  DEFAULT_RULES,
  type GameState,
  type GameView,
  type Language,
  type Result,
  type Seat,
  seededRng,
  WORDS,
} from "@clueflower/shared";
import { describe, expect, it, vi } from "vitest";
import { AiLimitError, describeAiError } from "./ai/errors.js";
import { createPracticeBot } from "./ai/practiceBot.js";
import type { AiClue, AiGardener } from "./ai/types.js";
import { newRoomState, RoomLogic } from "./room.js";

const firstOpen = async (view: GameView) => [view.cards.findIndex((c) => !c.bloomed && !c.pickedForThem)];

/** The AI's clue for its first `count` flowers still to find. */
const aiClue =
  (count = 1) =>
  async (view: GameView): Promise<AiClue> => ({
    word: "zzzyx",
    targets: view.cards.flatMap((c, i) => (c.yours === "flower" && !c.bloomed ? [i] : [])).slice(0, count),
  });

/** A human clue for one of `seat`'s flowers. */
const clueFor = (game: GameState | null, seat: Seat): Action => ({
  type: "giveClue",
  word: "zzzyx",
  targets: [game!.cards.findIndex((c) => c.key[seat] === "flower" && !c.bloomed)],
});

function room(mode: "solo" | "duo", ai: Partial<AiGardener> = {}, language: Language = "en") {
  const gardener: AiGardener = { kind: "claude", giveClue: aiClue(), chooseGuesses: firstOpen, ...ai };
  const onChange = vi.fn();
  const connected = new Set(["alice-123", "bob-45678"]);
  const state = newRoomState(
    "ABCD",
    { mode, language, playerId: "alice-123", nickname: "Alice" },
    DEFAULT_RULES,
    seededRng(7),
  );
  const logic = new RoomLogic(state, {
    ai: gardener,
    fallbackAi: createPracticeBot(seededRng(3)),
    onChange,
    isConnected: (id) => connected.has(id),
    describeError: describeAiError,
    rng: seededRng(9),
    aiPickDelayMs: 0,
  });
  /** Seats everyone and starts the game from the lobby. */
  const begin = () => {
    logic.join("alice-123");
    if (mode === "duo") {
      logic.join("bob-45678");
      expect(logic.setProfile("bob-45678", "Bob", true).ok).toBe(true);
    }
    expect(logic.start("alice-123")).toEqual({ ok: true, value: null });
  };
  return { logic, state, onChange, connected, begin };
}

const code = (result: Result<unknown>) => (result.ok ? null : result.error.code);

const flush = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("lobby", () => {
  it("seats two Gardeners in Duo without starting the game", () => {
    const { logic, state } = room("duo");
    expect(logic.join("alice-123")).toEqual({ ok: true, value: "a" });
    expect(logic.join("bob-45678")).toEqual({ ok: true, value: "b" });
    expect(state.game).toBeNull();
    expect(logic.join("carol-999").ok).toBe(false);
  });

  it("gives a returning player their old seat", () => {
    const { logic } = room("duo");
    logic.join("bob-45678");
    expect(logic.join("alice-123")).toEqual({ ok: true, value: "a" });
  });

  it("starts only when the host asks and the partner is here and ready", () => {
    const { logic, state, connected } = room("duo");
    logic.join("alice-123");
    expect(code(logic.start("alice-123"))).toBe("partnerMissing");
    logic.join("bob-45678");
    expect(code(logic.start("alice-123"))).toBe("partnerNotReady");
    expect(code(logic.setProfile("bob-45678", "  ", true))).toBe("nicknameNeeded");
    logic.setProfile("bob-45678", "Bob", true);
    expect(code(logic.start("bob-45678"))).toBe("notHost");
    connected.delete("bob-45678");
    expect(code(logic.start("alice-123"))).toBe("partnerMissing");
    connected.add("bob-45678");
    expect(logic.start("alice-123").ok).toBe(true);
    expect(state.game).toMatchObject({ phase: "clue", day: 1 });
  });

  it("needs the host's nickname to start", () => {
    const { logic } = room("solo");
    logic.join("alice-123");
    logic.setProfile("alice-123", "", false);
    expect(code(logic.start("alice-123"))).toBe("nicknameNeeded");
  });

  it("shows nicknames and ready flags, cleaned up", () => {
    const { logic } = room("duo");
    logic.join("alice-123");
    logic.join("bob-45678");
    logic.setProfile("bob-45678", "  Bob \u0007  the   Gardener with a very long name ", true);
    const seats = logic.viewFor("a").seats;
    expect(seats).toMatchObject([
      { seat: "a", nickname: "Alice", ready: false },
      { seat: "b", nickname: "Bob the Gardener wit", ready: true },
    ]);
    expect(logic.viewFor("b").host).toBe("a");
  });

  it("lets only the host change the language, which asks everyone to confirm again", () => {
    const { logic, state } = room("duo");
    logic.join("alice-123");
    logic.join("bob-45678");
    logic.setProfile("bob-45678", "Bob", true);
    expect(code(logic.setup("bob-45678", "fr"))).toBe("notHost");
    expect(logic.setup("alice-123", "fr").ok).toBe(true);
    expect(state.language).toBe("fr");
    expect(state.seats.b.ready).toBe(false);
  });

  it("freezes the setup and nicknames during a game", () => {
    const { logic, begin } = room("duo");
    begin();
    expect(code(logic.setup("alice-123", "fr"))).toBe("notInLobby");
    expect(code(logic.setProfile("bob-45678", "Robert", true))).toBe("notInLobby");
  });

  it("goes back to the lobby after a game, keeping nicknames and language", () => {
    const { logic, state, begin } = room("duo", {}, "fr");
    begin();
    expect(code(logic.toLobby("alice-123"))).toBe("gameStillRunning");
    state.game!.phase = "lost";
    expect(logic.toLobby("bob-45678").ok).toBe(true);
    expect(state.game).toBeNull();
    expect(state.seats.b).toMatchObject({ nickname: "Bob", ready: false });
    logic.setProfile("bob-45678", "Bob", true);
    logic.start("alice-123");
    expect(state.game!.language).toBe("fr");
    expect(state.game!.cards.every((c) => WORDS.fr.includes(c.word))).toBe(true);
  });
});

describe("RoomLogic", () => {
  it("lets whoever has a clue start, then only the partner picks", () => {
    const { logic, state, begin } = room("duo");
    begin();
    expect(logic.act("bob-45678", clueFor(state.game, "b")).ok).toBe(true);
    expect(logic.act("alice-123", clueFor(state.game, "a")).ok).toBe(false);
    expect(logic.act("bob-45678", { type: "guess", index: 0 })).toEqual({ ok: false, error: { code: "ownClue" } });
    expect(logic.act("mallory-1", { type: "guess", index: 0 }).ok).toBe(false);
  });

  it("shows the Seeker's maybes to the Clue Giver live, for that turn only", () => {
    const { logic, state, begin } = room("duo");
    begin();
    expect(code(logic.setMarks("bob-45678", [1]))).toBe("notPickTime");
    logic.act("alice-123", clueFor(state.game, "a"));
    expect(code(logic.setMarks("alice-123", [1]))).toBe("notPickTime");
    const flower = state.game!.cards.findIndex((c) => c.key.a === "flower" && !c.bloomed);
    const weed = state.game!.cards.findIndex((c) => c.key.a === "weed");
    expect(logic.setMarks("bob-45678", [flower, weed, weed, 99]).ok).toBe(true);
    expect(logic.viewFor("a").partnerMarks).toEqual([flower, weed]);
    expect(logic.viewFor("b").partnerMarks).toEqual([]);
    // A card leaves the marks once picked, and all of them go when the turn ends.
    logic.act("bob-45678", { type: "guess", index: flower });
    expect(logic.viewFor("a").partnerMarks).toEqual([weed]);
    logic.act("bob-45678", { type: "endGuessing" });
    expect(logic.viewFor("a").partnerMarks).toEqual([]);
  });

  it("sends each Gardener only their own side of the key, and only their own clue targets", () => {
    const { logic, state, begin } = room("duo");
    begin();
    logic.act("alice-123", clueFor(state.game, "a"));
    for (const seat of ["a", "b"] as const) {
      const view = logic.viewFor(seat).game!;
      expect(view.cards.map((c) => c.yours)).toEqual(state.game!.cards.map((c) => c.key[seat]));
      expect(view.cards.every((c) => c.theirs === null)).toBe(true);
    }
    expect(logic.viewFor("a").game!.log[0]).toHaveProperty("targets");
    expect(logic.viewFor("b").game!.log[0]).not.toHaveProperty("targets");
  });

  it("lets the human start in Solo: the AI waits on day 1", async () => {
    const giveClue = vi.fn(aiClue());
    const { logic, state, begin } = room("solo", { giveClue });
    begin();
    await logic.runAiTurn();
    expect(giveClue).not.toHaveBeenCalled();
    expect(state.game?.phase).toBe("clue");
  });

  it("lets the AI give the first clue when the human hands it over", async () => {
    const giveClue = vi.fn(aiClue(2));
    const { logic, state, begin } = room("solo", { giveClue });
    begin();
    expect(logic.act("alice-123", { type: "pass" }).ok).toBe(true);
    await flush();
    expect(giveClue).toHaveBeenCalledOnce();
    expect(state.game).toMatchObject({ phase: "guess", clueGiver: "b", clue: { word: "zzzyx", count: 2 } });
    expect(state.game!.log.at(-1)).toMatchObject({ type: "clue", targets: [expect.any(Number), expect.any(Number)] });
  });

  it("lets the AI pick after the human's clue, then give the next clue", async () => {
    const giveClue = vi.fn(aiClue());
    let weedForA = -1;
    const { logic, state, begin } = room("solo", { giveClue, chooseGuesses: async () => [weedForA] });
    begin();
    weedForA = state.game!.cards.findIndex((c) => c.key.a === "weed");
    logic.act("alice-123", clueFor(state.game, "a"));
    await flush();
    expect(state.game?.cards[weedForA]?.revealed.a).toBe(true);
    expect(state.game).toMatchObject({ day: 2, phase: "guess", clueGiver: "b" });
    expect(giveClue).toHaveBeenCalledOnce();
  });

  it("lets the AI pick its partner's flowers by itself in sudden death", async () => {
    let flowersForA: number[] = [];
    const chooseGuesses = vi.fn(async () => flowersForA);
    const { logic, state, begin } = room("solo", { chooseGuesses });
    begin();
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
    const giveClue = vi.fn(async (): Promise<AiClue> => {
      throw new AiLimitError("aiDailyBudget");
    });
    const { logic, state, begin } = room("solo", { giveClue });
    begin();
    logic.act("alice-123", { type: "pass" });
    await flush();
    expect(state.game?.phase).toBe("guess");
    expect(logic.viewFor("a").ai?.error).toEqual({ code: "aiDailyBudget" });
  });

  it("lets the practice bot give French clues for its own flower in a French room", async () => {
    const bot = createPracticeBot(seededRng(1));
    const { logic, state, begin } = room("solo", { giveClue: bot.giveClue }, "fr");
    begin();
    logic.act("alice-123", { type: "pass" });
    await flush();
    expect(state.game!.clue).toEqual({ word: "jardin", count: 1 });
    const event = state.game!.log.at(-1) as { targets: number[] };
    expect(state.game!.cards[event.targets[0]!]!.key.b).toBe("flower");
  });
});
