import {
  type Action,
  type ClientMessage,
  FATAL_CLOSE_CODES,
  type RoomView,
  type ServerMessage,
} from "@clueflower/shared";

export type ConnectionStatus = "connecting" | "open" | "reconnecting" | "closed";

export interface ConnectionEvents {
  onRoom: (room: RoomView) => void;
  onStatus: (status: ConnectionStatus) => void;
  /** The server refused the connection for good (unknown room, room full…). */
  onFatal: (error: string) => void;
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
  private readonly pending = new Map<number, (error: string | null) => void>();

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
      this.failPending("Connection lost. Try again.");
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

  /** Sends a move. Resolves to an error message, or null on success. */
  sendAction(action: Action): Promise<string | null> {
    return this.request((id) => ({ type: "action", id, action }));
  }

  requestRematch(): Promise<string | null> {
    return this.request((id) => ({ type: "rematch", id }));
  }

  private request(build: (id: number) => ClientMessage): Promise<string | null> {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return Promise.resolve("Not connected to the garden. Reconnecting…");
    }
    const id = this.nextId++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve("The garden server did not answer. Try again.");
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

  private failPending(error: string): void {
    for (const resolve of this.pending.values()) resolve(error);
    this.pending.clear();
  }
}
