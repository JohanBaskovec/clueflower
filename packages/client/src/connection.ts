import {
  type Action,
  type ClientMessage,
  FATAL_CLOSE_CODES,
  type Language,
  type Problem,
  problem,
  type RoomView,
  type ServerMessage,
} from "@clueflower/shared";

export type ConnectionStatus = "connecting" | "open" | "reconnecting" | "closed";

export interface ConnectionEvents {
  onRoom: (room: RoomView) => void;
  onStatus: (status: ConnectionStatus) => void;
  /** The server refused the connection for good (unknown room, room full…). */
  onFatal: (error: Problem) => void;
}

const FATAL = new Set<number>(Object.values(FATAL_CLOSE_CODES));
const ACK_TIMEOUT_MS = 8000;

/** One room's WebSocket, with automatic reconnects and request/ack matching. */
export class RoomConnection {
  private ws: WebSocket | null = null;
  private nextId = 1;
  private retries = 0;
  private stopped = false;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly pending = new Map<number, (error: Problem | null) => void>();

  constructor(
    private readonly roomId: string,
    private readonly playerId: string,
    private readonly events: ConnectionEvents,
  ) {}

  connect(): void {
    this.stopped = false;
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${protocol}//${location.host}/api/rooms/${encodeURIComponent(this.roomId)}/ws?playerId=${encodeURIComponent(this.playerId)}`;
    this.events.onStatus(this.retries === 0 ? "connecting" : "reconnecting");

    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onopen = () => {
      this.retries = 0;
      this.events.onStatus("open");
    };
    ws.onmessage = (event) => this.handle(JSON.parse(String(event.data)) as ServerMessage);
    ws.onclose = (event) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.failPending(problem("connectionLost"));
      if (this.stopped || FATAL.has(event.code)) {
        this.events.onStatus("closed");
        return;
      }
      this.events.onStatus("reconnecting");
      const delay = Math.min(10_000, 500 * 2 ** this.retries++);
      this.retryTimer = setTimeout(() => this.connect(), delay);
    };
  }

  close(): void {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    this.ws?.close(1000);
    this.ws = null;
  }

  /** Sends a move. Resolves to the problem, or null on success. */
  sendAction(action: Action): Promise<Problem | null> {
    return this.request((id) => ({ type: "action", id, action }));
  }

  /** Lobby: your nickname and whether you are ready. */
  setProfile(nickname: string, ready: boolean): Promise<Problem | null> {
    return this.request((id) => ({ type: "profile", id, nickname, ready }));
  }

  /** Lobby, host only. */
  setup(language: Language): Promise<Problem | null> {
    return this.request((id) => ({ type: "setup", id, language }));
  }

  /** Lobby, host only. */
  start(): Promise<Problem | null> {
    return this.request((id) => ({ type: "start", id }));
  }

  /** While you pick: your maybes, shown live to your partner. */
  setMarks(cards: readonly number[]): Promise<Problem | null> {
    return this.request((id) => ({ type: "marks", id, cards: [...cards] }));
  }

  /** After a game: back to the lobby. */
  toLobby(): Promise<Problem | null> {
    return this.request((id) => ({ type: "toLobby", id }));
  }

  private request(build: (id: number) => ClientMessage): Promise<Problem | null> {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return Promise.resolve(problem("notConnected"));
    }
    const id = this.nextId++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve(problem("noAnswer"));
      }, ACK_TIMEOUT_MS);
      this.pending.set(id, (error) => {
        clearTimeout(timer);
        resolve(error);
      });
      ws.send(JSON.stringify(build(id)));
    });
  }

  private handle(message: ServerMessage): void {
    switch (message.type) {
      case "room":
        this.events.onRoom(message.room);
        break;
      case "ack": {
        const resolve = this.pending.get(message.id);
        this.pending.delete(message.id);
        resolve?.(message.ok ? null : message.error);
        break;
      }
      case "fatal":
        this.stopped = true;
        this.events.onFatal(message.error);
        break;
    }
  }

  private failPending(error: Problem): void {
    for (const resolve of this.pending.values()) resolve(error);
    this.pending.clear();
  }
}
