import {
  ACTION_ROLE,
  type Action,
  applyAction,
  createGame,
  type CreateRoomRequest,
  type GameMode,
  type GameState,
  isGameOver,
  type Result,
  type Rng,
  type Role,
  type RoomView,
  type RulesConfig,
  viewFor,
  WORDS,
} from "@clueflower/shared";
import type { AiGardener } from "./ai/types.js";

export interface SeatState {
  playerId: string | null;
  isAi: boolean;
}

/** Everything about one room that must survive a restart. Plain JSON. */
export interface RoomState {
  id: string;
  mode: GameMode;
  rules: RulesConfig;
  seats: Record<Role, SeatState>;
  game: GameState | null;
  /** Increments with every new game, so a slow AI turn can tell it is stale. */
  gameNumber: number;
  aiError: string | null;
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
  describeError: (error: unknown) => string;
  rng?: Rng;
  /** Pause between the AI Seeker's picks, so humans can follow along. */
  aiPickDelayMs?: number;
}

const ROLES = ["clueGiver", "seeker"] as const;
const other = (role: Role): Role => (role === "clueGiver" ? "seeker" : "clueGiver");
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function deal(rules: RulesConfig, rng: Rng): GameState {
  const result = createGame(rules, WORDS, rng);
  if (!result.ok) throw new Error(`Cannot deal a game: ${result.error}`);
  return result.value;
}

/** A fresh room. Solo rooms are dealt at once; Duo rooms wait for the second Gardener. */
export function newRoomState(
  id: string,
  req: CreateRoomRequest,
  rules: RulesConfig,
  rng: Rng,
  now = Date.now(),
): RoomState {
  const seats = {
    [req.role]: { playerId: req.playerId, isAi: false },
    [other(req.role)]: { playerId: null, isAi: req.mode === "solo" },
  } as Record<Role, SeatState>;
  return {
    id,
    mode: req.mode,
    rules,
    seats,
    game: req.mode === "solo" ? deal(rules, rng) : null,
    gameNumber: req.mode === "solo" ? 1 : 0,
    aiError: null,
    aiCalls: 0,
    lastActivity: now,
  };
}

/** The rules of a room: seating, moves, rematches and the AI partner's turns. */
export class RoomLogic {
  private aiThinking = false;
  private readonly rng: Rng;

  constructor(
    readonly state: RoomState,
    private readonly deps: RoomDeps,
  ) {
    this.rng = deps.rng ?? Math.random;
  }

  roleOf(playerId: string): Role | null {
    return ROLES.find((r) => this.state.seats[r].playerId === playerId) ?? null;
  }

  /** Seats a player, or recognises a returning one. */
  join(playerId: string): Result<Role> {
    let role = this.roleOf(playerId);
    if (!role) {
      const free = ROLES.find((r) => !this.state.seats[r].isAi && this.state.seats[r].playerId === null);
      if (!free) return { ok: false, error: "This garden already has two Gardeners." };
      this.state.seats[free].playerId = playerId;
      role = free;
    }
    this.touch();
    if (!this.state.game && this.isFull()) this.startGame();
    else this.deps.onChange();
    return { ok: true, value: role };
  }

  act(playerId: string, action: Action): Result<null> {
    if (!this.state.game) return { ok: false, error: "The game has not started yet." };
    const role = this.roleOf(playerId);
    if (!role) return { ok: false, error: "You are not a Gardener in this room." };
    if (ACTION_ROLE[action.type] !== role) return { ok: false, error: "It is your partner's move." };
    const result = this.apply(action);
    if (result.ok) void this.runAiTurn();
    return result;
  }

  rematch(playerId: string): Result<null> {
    if (!this.state.game) return { ok: false, error: "No game to replay." };
    if (!this.roleOf(playerId)) return { ok: false, error: "You are not a Gardener in this room." };
    if (!isGameOver(this.state.game)) return { ok: false, error: "The current game is still running." };
    // Swap roles, so whoever saw the key last time seeks this time.
    const { clueGiver, seeker } = this.state.seats;
    this.state.seats = { clueGiver: seeker, seeker: clueGiver };
    this.startGame();
    return { ok: true, value: null };
  }

  viewFor(role: Role): RoomView {
    const { seats, game } = this.state;
    const hasAi = ROLES.some((r) => seats[r].isAi);
    return {
      roomId: this.state.id,
      mode: this.state.mode,
      you: { role },
      seats: ROLES.map((r) => {
        const seat = seats[r];
        return {
          role: r,
          isAi: seat.isAi,
          occupied: seat.isAi || seat.playerId !== null,
          connected: seat.isAi || (seat.playerId !== null && this.deps.isConnected(seat.playerId)),
        };
      }),
      game: game ? viewFor(game, role) : null,
      ai: hasAi ? { kind: this.deps.ai.kind, thinking: this.aiThinking, error: this.state.aiError } : null,
    };
  }

  /** Plays the AI's move if it is the AI's turn. Safe to call at any time. */
  async runAiTurn(): Promise<void> {
    const role = ROLES.find((r) => this.state.seats[r].isAi);
    const game = this.state.game;
    if (!role || !game || this.aiThinking) return;
    const aiMoves =
      (role === "clueGiver" && game.phase === "clue") || (role === "seeker" && game.phase === "guess");
    if (!aiMoves) return;

    const gameNumber = this.state.gameNumber;
    const day = game.day;
    const stillCurrent = () =>
      this.state.gameNumber === gameNumber && this.state.game?.day === day && !isGameOver(this.state.game);

    this.aiThinking = true;
    this.state.aiError = null;
    this.deps.onChange();
    try {
      if (role === "clueGiver") {
        const clue = await this.withFallback((ai) => ai.giveClue(viewFor(game, "clueGiver")));
        if (stillCurrent()) this.apply({ type: "giveClue", word: clue.word, count: clue.count });
      } else {
        const picks = await this.withFallback((ai) => ai.chooseGuesses(viewFor(game, "seeker")));
        for (const index of picks) {
          if (!stillCurrent() || this.state.game?.phase !== "guess") break;
          await sleep(this.deps.aiPickDelayMs ?? 900);
          if (!stillCurrent()) break;
          this.apply({ type: "guess", index });
        }
        if (stillCurrent() && this.state.game?.phase === "guess") this.apply({ type: "endGuessing" });
      }
    } catch (error) {
      this.state.aiError = this.deps.describeError(error);
      console.error("[ai] turn failed:", error);
    } finally {
      this.aiThinking = false;
      this.deps.onChange();
    }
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
    this.state.game = deal(this.state.rules, this.rng);
    this.state.gameNumber += 1;
    this.state.aiError = null;
    this.touch();
    this.deps.onChange();
    void this.runAiTurn();
  }

  private apply(action: Action): Result<null> {
    if (!this.state.game) return { ok: false, error: "The game has not started yet." };
    const result = applyAction(this.state.game, action);
    if (!result.ok) return result;
    this.state.game = result.value;
    this.touch();
    this.deps.onChange();
    return { ok: true, value: null };
  }

  private isFull(): boolean {
    return ROLES.every((r) => this.state.seats[r].isAi || this.state.seats[r].playerId !== null);
  }

  private touch(): void {
    this.state.lastActivity = Date.now();
  }
}
