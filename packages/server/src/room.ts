import {
  type Action,
  applyAction,
  canPick,
  cleanNickname,
  createGame,
  type CreateRoomRequest,
  type GameMode,
  type GameState,
  isGameOver,
  type Language,
  partnerOf,
  type Phase,
  type Problem,
  problem,
  type Result,
  type Rng,
  type RoomView,
  type RulesConfig,
  type Seat,
  SEATS,
  viewFor,
} from "@clueflower/shared";
import type { AiGardener } from "./ai/types.js";

export interface SeatState {
  playerId: string | null;
  isAi: boolean;
  nickname: string | null;
  /** Lobby only: ready for the host to start. */
  ready: boolean;
}

/** Maybes a Gardener marked while picking, stamped with the turn they belong to. */
export interface SeatMarks {
  gameNumber: number;
  day: number;
  phase: Phase;
  cards: number[];
}

/** The creator sits here and hosts: sets up and starts each game. */
export const HOST: Seat = "a";

/** Everything about one room that must survive a restart. Plain JSON. */
export interface RoomState {
  id: string;
  mode: GameMode;
  /** Language of the words and clues of the next (or current) game. The host picks it in the lobby. */
  language: Language;
  rules: RulesConfig;
  seats: Record<Seat, SeatState>;
  /** Null in the lobby, before each game. */
  game: GameState | null;
  /** Increments with every new game, so a slow AI turn can tell it is stale. */
  gameNumber: number;
  aiError: Problem | null;
  /** What each Gardener marked as maybes while picking, shown live to their partner. */
  marks: Record<Seat, SeatMarks | null>;
  /** Claude API requests made by this room so far. */
  aiCalls: number;
  lastActivity: number;
}

export interface RoomDeps {
  ai: AiGardener;
  /** Plays when `ai` fails or a budget is used up. */
  fallbackAi: AiGardener;
  /** Called after every change: persist and broadcast. */
  onChange: () => void;
  isConnected: (playerId: string) => boolean;
  describeError: (error: unknown) => Problem;
  rng?: Rng;
  /** Pause between the AI Seeker's picks, so humans can follow along. */
  aiPickDelayMs?: number;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function deal(rules: RulesConfig, language: Language, rng: Rng): GameState {
  const result = createGame(rules, language, rng);
  if (!result.ok) throw new Error(`Cannot deal a game: ${JSON.stringify(result.error)}`);
  return result.value;
}

/**
 * A fresh room, in its lobby. The creator sits at seat "a" and hosts. Solo
 * rooms seat the AI at "b"; Duo rooms wait for the second Gardener.
 */
export function newRoomState(
  id: string,
  req: CreateRoomRequest,
  rules: RulesConfig,
  rng: Rng,
  now = Date.now(),
): RoomState {
  const nickname = cleanNickname(req.nickname ?? "") || null;
  const seats: Record<Seat, SeatState> = {
    a: { playerId: req.playerId, isAi: false, nickname, ready: false },
    b: { playerId: null, isAi: req.mode === "solo", nickname: null, ready: req.mode === "solo" },
  };
  return {
    id,
    mode: req.mode,
    language: req.language,
    rules,
    seats,
    game: null,
    gameNumber: 0,
    aiError: null,
    marks: { a: null, b: null },
    aiCalls: 0,
    lastActivity: now,
  };
}

/** The rules of a room: seating, the lobby, moves and the AI partner's turns. */
export class RoomLogic {
  private aiThinking = false;
  private readonly rng: Rng;

  constructor(
    readonly state: RoomState,
    private readonly deps: RoomDeps,
  ) {
    this.rng = deps.rng ?? Math.random;
  }

  seatOf(playerId: string): Seat | null {
    return SEATS.find((s) => this.state.seats[s].playerId === playerId) ?? null;
  }

  /** Seats a player, or recognises a returning one. */
  join(playerId: string): Result<Seat> {
    let seat = this.seatOf(playerId);
    if (!seat) {
      const free = SEATS.find((s) => !this.state.seats[s].isAi && this.state.seats[s].playerId === null);
      if (!free) return { ok: false, error: problem("roomFull") };
      this.state.seats[free].playerId = playerId;
      seat = free;
    }
    this.touch();
    this.deps.onChange();
    return { ok: true, value: seat };
  }

  /** Lobby: a Gardener's nickname and whether they are ready. */
  setProfile(playerId: string, rawNickname: string, ready: boolean): Result<null> {
    const seat = this.seatOf(playerId);
    if (!seat) return { ok: false, error: problem("notInRoom") };
    if (this.state.game) return { ok: false, error: problem("notInLobby") };
    const nickname = cleanNickname(rawNickname) || null;
    if (ready && !nickname) return { ok: false, error: problem("nicknameNeeded") };
    this.state.seats[seat].nickname = nickname;
    this.state.seats[seat].ready = ready && seat !== HOST;
    this.touch();
    this.deps.onChange();
    return { ok: true, value: null };
  }

  /** Lobby, host only: the next game's language. Everyone must confirm again. */
  setup(playerId: string, language: Language): Result<null> {
    const check = this.hostInLobby(playerId);
    if (!check.ok) return check;
    if (language !== this.state.language) {
      this.state.language = language;
      for (const s of SEATS) if (!this.state.seats[s].isAi) this.state.seats[s].ready = false;
    }
    this.touch();
    this.deps.onChange();
    return { ok: true, value: null };
  }

  /** Lobby, host only: deals the game once every other Gardener is here and ready. */
  start(playerId: string): Result<null> {
    const check = this.hostInLobby(playerId);
    if (!check.ok) return check;
    if (!this.state.seats[HOST].nickname) return { ok: false, error: problem("nicknameNeeded") };
    for (const s of SEATS) {
      const seat = this.state.seats[s];
      if (s === HOST || seat.isAi) continue;
      if (seat.playerId === null || !this.deps.isConnected(seat.playerId)) {
        return { ok: false, error: problem("partnerMissing") };
      }
      if (!seat.ready) return { ok: false, error: problem("partnerNotReady") };
    }
    this.startGame();
    return { ok: true, value: null };
  }

  /** After a game: back to the lobby, where the host sets up the next one. */
  toLobby(playerId: string): Result<null> {
    if (!this.state.game) return { ok: false, error: problem("noGameToReplay") };
    if (!this.seatOf(playerId)) return { ok: false, error: problem("notInRoom") };
    if (!isGameOver(this.state.game)) return { ok: false, error: problem("gameStillRunning") };
    this.state.game = null;
    this.state.gameNumber += 1;
    this.state.aiError = null;
    for (const s of SEATS) if (!this.state.seats[s].isAi) this.state.seats[s].ready = false;
    this.touch();
    this.deps.onChange();
    return { ok: true, value: null };
  }

  private hostInLobby(playerId: string): Result<null> {
    const seat = this.seatOf(playerId);
    if (!seat) return { ok: false, error: problem("notInRoom") };
    if (seat !== HOST) return { ok: false, error: problem("notHost") };
    if (this.state.game) return { ok: false, error: problem("notInLobby") };
    return { ok: true, value: null };
  }

  act(playerId: string, action: Action): Result<null> {
    if (!this.state.game) return { ok: false, error: problem("gameNotStarted") };
    const seat = this.seatOf(playerId);
    if (!seat) return { ok: false, error: problem("notInRoom") };
    const result = this.apply(seat, action);
    if (result.ok) void this.runAiTurn();
    return result;
  }

  /** While picking: the cards this Gardener marked as maybes, for their partner to see live. */
  setMarks(playerId: string, cards: number[]): Result<null> {
    const game = this.state.game;
    if (!game) return { ok: false, error: problem("gameNotStarted") };
    const seat = this.seatOf(playerId);
    if (!seat) return { ok: false, error: problem("notInRoom") };
    if (!canPick(game, seat)) return { ok: false, error: problem("notPickTime") };
    const valid = [...new Set(cards)].filter((i) => Number.isInteger(i) && i >= 0 && i < game.cards.length);
    this.state.marks[seat] = { gameNumber: this.state.gameNumber, day: game.day, phase: game.phase, cards: valid };
    this.deps.onChange();
    return { ok: true, value: null };
  }

  /** A Gardener's maybes, if they belong to this very turn and the cards can still be picked. */
  private liveMarks(seat: Seat): number[] {
    const game = this.state.game;
    const marks = this.state.marks[seat];
    if (!game || !marks || !canPick(game, seat)) return [];
    if (marks.gameNumber !== this.state.gameNumber || marks.day !== game.day || marks.phase !== game.phase) return [];
    const forSide = partnerOf(seat);
    return marks.cards.filter((i) => {
      const card = game.cards[i];
      return card !== undefined && !card.bloomed && !card.revealed[forSide];
    });
  }

  viewFor(you: Seat): RoomView {
    const { seats, game } = this.state;
    const hasAi = SEATS.some((s) => seats[s].isAi);
    return {
      roomId: this.state.id,
      mode: this.state.mode,
      language: this.state.language,
      you: { seat: you },
      host: HOST,
      seats: SEATS.map((s) => {
        const seat = seats[s];
        return {
          seat: s,
          isAi: seat.isAi,
          nickname: seat.isAi ? null : seat.nickname,
          ready: seat.isAi || seat.ready,
          occupied: seat.isAi || seat.playerId !== null,
          connected: seat.isAi || (seat.playerId !== null && this.deps.isConnected(seat.playerId)),
        };
      }),
      game: game ? viewFor(game, you) : null,
      ai: hasAi ? { kind: this.deps.ai.kind, thinking: this.aiThinking, error: this.state.aiError } : null,
      partnerMarks: this.liveMarks(partnerOf(you)),
    };
  }

  /**
   * Plays the AI's move if it is the AI's turn. Safe to call at any time.
   * On day 1 nobody is chosen to give the first clue: the AI waits for the
   * human to give one or to hand it over. In sudden death the AI picks its
   * cards by itself while the human picks theirs.
   */
  async runAiTurn(): Promise<void> {
    const seat = SEATS.find((s) => this.state.seats[s].isAi);
    const game = this.state.game;
    if (!seat || !game || this.aiThinking) return;
    const givesClue = game.phase === "clue" && game.clueGiver === seat;
    if (!givesClue && !canPick(game, seat)) return;

    const gameNumber = this.state.gameNumber;
    const { day, phase } = game;
    const eventsBefore = game.log.length;
    const stillCurrent = () =>
      this.state.gameNumber === gameNumber &&
      this.state.game?.day === day &&
      this.state.game.phase === (givesClue ? "clue" : phase);

    this.aiThinking = true;
    this.state.aiError = null;
    this.deps.onChange();
    let played = false;
    try {
      const view = viewFor(game, seat);
      if (givesClue) {
        const clue = await this.withFallback((ai) => ai.giveClue(view));
        if (stillCurrent()) this.apply(seat, { type: "giveClue", word: clue.word, targets: clue.targets });
      } else {
        const chosen = await this.withFallback((ai) => ai.chooseGuesses(view));
        for (const index of chosen) {
          await sleep(this.deps.aiPickDelayMs ?? 900);
          if (!stillCurrent() || !canPick(this.state.game as GameState, seat)) break;
          this.apply(seat, { type: "guess", index });
        }
        if (stillCurrent() && phase === "guess") this.apply(seat, { type: "endGuessing" });
      }
      played = true;
    } catch (error) {
      this.state.aiError = this.deps.describeError(error);
      console.error("[ai] turn failed:", error);
    } finally {
      this.aiThinking = false;
      this.deps.onChange();
    }
    // After picking, the AI often gives the next clue too (or, in sudden
    // death, keeps picking). Only go again if the game moved on.
    if (played && (this.state.game?.log.length ?? 0) > eventsBefore) await this.runAiTurn();
  }

  private async withFallback<T>(move: (ai: AiGardener) => Promise<T>): Promise<T> {
    try {
      return await move(this.deps.ai);
    } catch (error) {
      if (this.deps.ai.kind === "practice") throw error;
      console.error("[ai] falling back to the practice bot:", error);
      this.state.aiError = this.deps.describeError(error);
      return move(this.deps.fallbackAi);
    }
  }

  private startGame(): void {
    this.state.game = deal(this.state.rules, this.state.language, this.rng);
    this.state.gameNumber += 1;
    this.state.aiError = null;
    this.touch();
    this.deps.onChange();
    void this.runAiTurn();
  }

  private apply(seat: Seat, action: Action): Result<null> {
    if (!this.state.game) return { ok: false, error: problem("gameNotStarted") };
    const result = applyAction(this.state.game, seat, action);
    if (!result.ok) return result;
    this.state.game = result.value;
    this.touch();
    this.deps.onChange();
    return { ok: true, value: null };
  }

  private touch(): void {
    this.state.lastActivity = Date.now();
  }
}
