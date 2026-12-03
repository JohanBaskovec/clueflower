import {
  type CreateRoomRequest,
  DEFAULT_RULES,
  FATAL_CLOSE_CODES,
  type Problem,
  problem,
  type Result,
  type ServerMessage,
} from "@clueflower/shared";
import { DurableObject } from "cloudflare:workers";
import { AiLimitError, createAiGardener, createPracticeBot, describeAiError } from "../ai/index.js";
import { type Env, readSettings, type Settings } from "../env.js";
import { newRoomState, RoomLogic, type RoomState } from "../room.js";
import { ClientMessageSchema } from "../validation.js";

const DAY = 24 * 60 * 60 * 1000;

interface Attachment {
  playerId: string;
}

/**
 * One Durable Object per room. It owns the full game state (the only place
 * the key exists), holds both players' WebSockets, and runs the AI's turns.
 * Uses the WebSocket Hibernation API, so idle rooms cost nothing.
 */
export class GardenRoomObject extends DurableObject<Env> {
  private logic: RoomLogic | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<RoomState>("room");
      // Rooms saved under the first rules (Clue Giver and Seeker seats) cannot be resumed.
      if (saved && !("a" in saved.seats)) await ctx.storage.deleteAll();
      else if (saved) {
        // Rooms from before the French version were all English.
        saved.language ??= "en";
        if (saved.game) saved.game.language ??= "en";
        // Rooms from before the lobby had no nicknames or ready flags.
        for (const seat of Object.values(saved.seats)) {
          seat.nickname ??= null;
          seat.ready ??= seat.isAi;
        }
        // Rooms from before live maybes.
        saved.marks ??= { a: null, b: null };
        this.attach(saved);
      }
    });
  }

  /** Called once by the Worker when the room is created. */
  async init(roomId: string, req: CreateRoomRequest): Promise<Result<null>> {
    if (this.logic) return { ok: false, error: problem("roomIdTaken") };
    this.attach(newRoomState(roomId, req, DEFAULT_RULES, Math.random));
    await this.persist();
    return { ok: true, value: null };
  }

  override async fetch(request: Request): Promise<Response> {
    const playerId = new URL(request.url).searchParams.get("playerId") ?? "";
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);

    if (playerId.length < 8 || playerId.length > 64) {
      this.reject(server, FATAL_CLOSE_CODES.badRequest, problem("missingPlayerId"));
    } else if (!this.logic) {
      this.reject(server, FATAL_CLOSE_CODES.roomNotFound, problem("roomNotFound"));
    } else {
      server.serializeAttachment({ playerId } satisfies Attachment);
      const joined = this.logic.join(playerId);
      if (!joined.ok) {
        this.reject(server, FATAL_CLOSE_CODES.roomFull, joined.error);
      } else {
        void this.logic.runAiTurn();
      }
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const attachment = ws.deserializeAttachment() as Attachment | null;
    if (!this.logic || !attachment) return;

    let parsed;
    try {
      parsed = ClientMessageSchema.safeParse(JSON.parse(typeof raw === "string" ? raw : new TextDecoder().decode(raw)));
    } catch {
      return;
    }
    if (!parsed.success) return;

    const message = parsed.data;
    const player = attachment.playerId;
    const result =
      message.type === "action"
        ? this.logic.act(player, message.action)
        : message.type === "profile"
          ? this.logic.setProfile(player, message.nickname, message.ready)
          : message.type === "setup"
            ? this.logic.setup(player, message.language)
            : message.type === "start"
              ? this.logic.start(player)
              : message.type === "marks"
                ? this.logic.setMarks(player, message.cards)
                : this.logic.toLobby(player);
    this.send(ws, result.ok ? { type: "ack", id: message.id, ok: true } : { type: "ack", id: message.id, ok: false, error: result.error });
    // Resume an AI turn that a restart may have interrupted.
    void this.logic.runAiTurn();
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 ? 1000 : code);
    } catch {
      // Already closed.
    }
    this.broadcast();
  }

  override async webSocketError(): Promise<void> {
    this.broadcast();
  }

  /** Clears rooms nobody has touched for a day. */
  override async alarm(): Promise<void> {
    const state = this.logic?.state;
    if (!state) return;
    const idle = Date.now() - state.lastActivity;
    if (idle >= DAY && this.openSockets().length === 0) {
      this.logic = null;
      await this.ctx.storage.deleteAll();
    } else {
      await this.ctx.storage.setAlarm(state.lastActivity + DAY);
    }
  }

  private attach(state: RoomState): void {
    const settings = readSettings(this.env);
    this.logic = new RoomLogic(state, {
      ai: createAiGardener(settings, () => this.reserveAiCall(state, settings)),
      fallbackAi: createPracticeBot(),
      onChange: () => this.changed(),
      isConnected: (playerId) => this.openSockets().some((ws) => this.playerOf(ws) === playerId),
      describeError: describeAiError,
    });
  }

  /** App-side budgets, checked before every Claude API request. */
  private async reserveAiCall(state: RoomState, settings: Settings): Promise<void> {
    if (state.aiCalls >= settings.aiMaxCallsPerRoom) {
      throw new AiLimitError("aiRoomBudget");
    }
    const guard = this.env.GUARD.get(this.env.GUARD.idFromName("global"));
    if (!(await guard.takeAiCall())) {
      throw new AiLimitError("aiDailyBudget");
    }
    state.aiCalls += 1;
    await this.persist();
  }

  private changed(): void {
    void this.persist();
    this.broadcast();
  }

  private async persist(): Promise<void> {
    const state = this.logic?.state;
    if (!state) return;
    await this.ctx.storage.put("room", state);
    await this.ctx.storage.setAlarm(state.lastActivity + DAY);
  }

  /** Sends every connected Gardener their own view (their side of the key), never more. */
  private broadcast(): void {
    if (!this.logic) return;
    for (const ws of this.openSockets()) {
      const seat = this.logic.seatOf(this.playerOf(ws) ?? "");
      if (seat) this.send(ws, { type: "room", room: this.logic.viewFor(seat) });
    }
  }

  private openSockets(): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN);
  }

  private playerOf(ws: WebSocket): string | null {
    return (ws.deserializeAttachment() as Attachment | null)?.playerId ?? null;
  }

  private send(ws: WebSocket, message: ServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // The socket closed in between; the close handler will update the room.
    }
  }

  private reject(ws: WebSocket, code: number, error: Problem): void {
    this.send(ws, { type: "fatal", error });
    ws.close(code, error.code);
  }
}
