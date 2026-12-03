import type { Action, Role } from "./types.js";
import type { GameView } from "./view.js";

/** Typed Socket.IO events shared by the server and the client. */

export type GameMode = "solo" | "duo";

export type Ack<T> = { ok: true; data: T } | { ok: false; error: string };

export interface SeatView {
  role: Role;
  isAi: boolean;
  /** A human seat with nobody in it yet, or whose player dropped. */
  connected: boolean;
  occupied: boolean;
}

export interface RoomView {
  roomId: string;
  mode: GameMode;
  you: { role: Role };
  seats: SeatView[];
  /** null while the room waits for its second Gardener. */
  game: GameView | null;
  ai: { kind: "claude" | "practice"; thinking: boolean; error: string | null } | null;
}

export interface CreateRoomRequest {
  mode: GameMode;
  role: Role;
  playerId: string;
}

export interface JoinRoomRequest {
  roomId: string;
  playerId: string;
}

export interface ClientToServerEvents {
  "room:create": (req: CreateRoomRequest, ack: (res: Ack<{ roomId: string }>) => void) => void;
  "room:join": (req: JoinRoomRequest, ack: (res: Ack<RoomView>) => void) => void;
  "game:action": (action: Action, ack: (res: Ack<null>) => void) => void;
  /** Starts a new game in the same room, with roles swapped. */
  "game:rematch": (ack: (res: Ack<null>) => void) => void;
}

export interface ServerToClientEvents {
  "room:update": (room: RoomView) => void;
}
