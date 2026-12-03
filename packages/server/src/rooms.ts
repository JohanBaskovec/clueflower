import {
  ACTION_ROLE,
  type Action,
  applyAction,
  createGame,
  type CreateRoomRequest,
  DEFAULT_RULES,
  type GameMode,
  type GameState,
  isGameOver,
  type Result,
  type Role,
  type RoomView,
  type RulesConfig,
  viewFor,
  WORDS,
} from "@clueflower/shared";
import { type AiGardener, createPracticeBot } from "./ai/index.js";

interface Seat {
  playerId: string | null;
  isAi: boolean;
  /** Open sockets for this seat (a player may have several tabs). */
  sockets: Set<string>;
}

export interface Room {
  id: string;
  mode: GameMode;
  rules: RulesConfig;
  seats: Record<Role, Seat>;
  game: GameState | null;
  /** Increments with every new game, so a slow AI turn can tell it is stale. */
  gameNumber: number;
  aiThinking: boolean;
  aiError: string | null;
  lastActivity: number;
}

export interface RoomManagerOptions {
  ai: AiGardener;
  /** Called whenever a room changes; the transport sends each seat its view. */
  onChange: (room: Room) => void;
  rng?: () => number;
  /** Pause between the AI Seeker's picks, so humans can follow along. */
  aiPickDelayMs?: number;
}

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O
const other = (role: Role): Role => (role === "clueGiver" ? "seeker" : "clueGiver");
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly fallbackAi: AiGardener;
  private readonly rng: () => number;
  private readonly aiPickDelayMs: number;

  constructor(private readonly options: RoomManagerOptions) {
    this.rng = options.rng ?? Math.random;
    this.aiPickDelayMs = options.aiPickDelayMs ?? 900;
    this.fallbackAi = createPracticeBot(this.rng);
  }

  get(roomId: string): Room | undefined {
    return this.rooms.get(roomId.toUpperCase());
  }

  createRoom(req: CreateRoomRequest, rules: RulesConfig = DEFAULT_RULES): Result<Room> {
    if (req.mode !== "solo" && req.mode !== "duo") return { ok: false, error: "Unknown mode." };
    if (req.role !== "clueGiver" && req.role !== "seeker") return { ok: false, error: "Unknown role." };

    const room: Room = {
      id: this.newRoomId(),
      mode: req.mode,
      rules,
      seats: {
        [req.role]: { playerId: req.playerId, isAi: false, sockets: new Set() },
        [other(req.role)]: { playerId: null, isAi: req.mode === "solo", sockets: new Set() },
      } as Record<Role, Seat>,
      game: null,
      gameNumber: 0,
      aiThinking: false,
      aiError: null,
      lastActivity: Date.now(),
    };
    this.rooms.set(room.id, room);
    if (req.mode === "solo") this.startGame(room);
    return { ok: true, value: room };
  }

  /** Seats a player (or reseats a returning one) and attaches their socket. */
  join(roomId: string, playerId: string, socketId: string): Result<{ room: Room; role: Role }> {
    const room = this.get(roomId);
    if (!room) return { ok: false, error: "This garden does not exist (or has been cleared)." };

    let role = this.roleOf(room, playerId);
    if (!role) {
      const free = (["clueGiver", "seeker"] as const).find(
        (r) => !room.seats[r].isAi && room.seats[r].playerId === null,
      );
      if (!free) return { ok: false, error: "This garden already has two Gardeners." };
      room.seats[free].playerId = playerId;
      role = free;
    }
    room.seats[role].sockets.add(socketId);
    room.lastActivity = Date.now();

    if (!room.game && this.isFull(room)) this.startGame(room);
    else this.options.onChange(room);
    return { ok: true, value: { room, role } };
  }

  /** Detaches a socket; the seat stays reserved so the player can come back. */
  leave(roomId: string, socketId: string): void {
    const room = this.get(roomId);
    if (!room) return;
    for (const seat of Object.values(room.seats)) seat.sockets.delete(socketId);
    this.options.onChange(room);
  }

  act(roomId: string, playerId: string, action: Action): Result<null> {
    const room = this.get(roomId);
    if (!room?.game) return { ok: false, error: "No game is running here." };
    const role = this.roleOf(room, playerId);
    if (!role) return { ok: false, error: "You are not a Gardener in this room." };
    if (ACTION_ROLE[action.type] !== role) return { ok: false, error: "It is your partner's move." };
    return this.apply(room, action);
  }

  rematch(roomId: string, playerId: string): Result<null> {
    const room = this.get(roomId);
    if (!room?.game) return { ok: false, error: "No game to replay." };
    if (!this.roleOf(room, playerId)) return { ok: false, error: "You are not a Gardener in this room." };
    if (!isGameOver(room.game)) return { ok: false, error: "The current game is still running." };

    // Swap roles, so whoever saw the key last time seeks this time.
    const { clueGiver, seeker } = room.seats;
    room.seats = { clueGiver: seeker, seeker: clueGiver };
    this.startGame(room);
    return { ok: true, value: null };
  }

  roomViewFor(room: Room, role: Role): RoomView {
    const aiSeat = Object.values(room.seats).some((s) => s.isAi);
    return {
      roomId: room.id,
      mode: room.mode,
      you: { role },
      seats: (["clueGiver", "seeker"] as const).map((r) => ({
        role: r,
        isAi: room.seats[r].isAi,
        occupied: room.seats[r].isAi || room.seats[r].playerId !== null,
        connected: room.seats[r].isAi || room.seats[r].sockets.size > 0,
      })),
      game: room.game ? viewFor(room.game, role) : null,
      ai: aiSeat
        ? { kind: this.options.ai.kind, thinking: room.aiThinking, error: room.aiError }
        : null,
    };
  }

  /** Removes rooms nobody has touched for a while. Returns how many were removed. */
  sweep(maxIdleMs: number, now = Date.now()): number {
    let removed = 0;
    for (const [id, room] of this.rooms) {
      const someoneHere = Object.values(room.seats).some((s) => s.sockets.size > 0);
      if (!someoneHere && now - room.lastActivity > maxIdleMs) {
        this.rooms.delete(id);
        removed++;
      }
    }
    return removed;
  }

  private startGame(room: Room): void {
    const result = createGame(room.rules, WORDS, this.rng);
    if (!result.ok) throw new Error(`Cannot deal a game: ${result.error}`);
    room.game = result.value;
    room.gameNumber += 1;
    room.aiError = null;
    room.lastActivity = Date.now();
    this.options.onChange(room);
    void this.runAiTurn(room);
  }

  private apply(room: Room, action: Action): Result<null> {
    if (!room.game) return { ok: false, error: "No game is running here." };
    const result = applyAction(room.game, action);
    if (!result.ok) return result;
    room.game = result.value;
    room.lastActivity = Date.now();
    this.options.onChange(room);
    void this.runAiTurn(room);
    return { ok: true, value: null };
  }

  private aiRole(room: Room): Role | null {
    if (room.seats.clueGiver.isAi) return "clueGiver";
    if (room.seats.seeker.isAi) return "seeker";
    return null;
  }

  /** Plays the AI's move if it is the AI's turn. Safe to call at any time. */
  private async runAiTurn(room: Room): Promise<void> {
    const role = this.aiRole(room);
    const game = room.game;
    if (!role || !game || room.aiThinking) return;
    const aiMoves =
      (role === "clueGiver" && game.phase === "clue") || (role === "seeker" && game.phase === "guess");
    if (!aiMoves) return;

    const gameNumber = room.gameNumber;
    const day = game.day;
    const stillCurrent = () =>
      room.gameNumber === gameNumber && room.game?.day === day && !isGameOver(room.game);

    room.aiThinking = true;
    room.aiError = null;
    this.options.onChange(room);
    try {
      if (role === "clueGiver") {
        const clue = await this.withFallback(room, (ai) => ai.giveClue(viewFor(game, "clueGiver")));
        if (stillCurrent()) {
          room.aiThinking = false;
          this.apply(room, { type: "giveClue", word: clue.word, count: clue.count });
        }
      } else {
        const picks = await this.withFallback(room, (ai) => ai.chooseGuesses(viewFor(game, "seeker")));
        for (const index of picks) {
          if (!stillCurrent() || room.game?.phase !== "guess") break;
          await sleep(this.aiPickDelayMs);
          if (!stillCurrent()) break;
          this.applyAiMove(room, { type: "guess", index });
        }
        if (stillCurrent() && room.game?.phase === "guess") {
          this.applyAiMove(room, { type: "endGuessing" });
        }
      }
    } catch (error) {
      room.aiError = error instanceof Error ? error.message : String(error);
      console.error("[ai] turn failed:", error);
    } finally {
      room.aiThinking = false;
      this.options.onChange(room);
    }
  }

  /** Applies one AI Seeker pick without starting another AI turn. */
  private applyAiMove(room: Room, action: Action): void {
    if (!room.game) return;
    const result = applyAction(room.game, action);
    if (result.ok) {
      room.game = result.value;
      room.lastActivity = Date.now();
      this.options.onChange(room);
    }
  }

  /** Tries the configured AI; on failure, notes the error and asks the practice bot. */
  private async withFallback<T>(room: Room, move: (ai: AiGardener) => Promise<T>): Promise<T> {
    try {
      return await move(this.options.ai);
    } catch (error) {
      if (this.options.ai === this.fallbackAi || this.options.ai.kind === "practice") throw error;
      console.error("[ai] falling back to the practice bot:", error);
      room.aiError = "Claude could not play this move, so the practice bot stepped in.";
      return move(this.fallbackAi);
    }
  }

  private roleOf(room: Room, playerId: string): Role | null {
    if (room.seats.clueGiver.playerId === playerId) return "clueGiver";
    if (room.seats.seeker.playerId === playerId) return "seeker";
    return null;
  }

  private isFull(room: Room): boolean {
    return Object.values(room.seats).every((s) => s.isAi || s.playerId !== null);
  }

  private newRoomId(): string {
    for (;;) {
      let id = "";
      for (let i = 0; i < 4; i++) id += ROOM_ALPHABET[Math.floor(this.rng() * ROOM_ALPHABET.length)];
      if (!this.rooms.has(id)) return id;
    }
  }
}
