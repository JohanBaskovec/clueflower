import type { Action, Role } from "./types.js";
import type { GameView } from "./view.js";

/**
 * Wire protocol between the browser and the game server.
 *
 * - POST /api/rooms with a CreateRoomRequest → CreateRoomResponse
 * - GET  /api/rooms/:id/ws?playerId=… upgrades to a WebSocket that carries
 *   ClientMessage (browser → server) and ServerMessage (server → browser) as JSON.
 */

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

export type CreateRoomResponse = Ack<{ roomId: string }>;

export type ClientMessage =
  | { type: "action"; id: number; action: Action }
  /** Starts a new game in the same room, with roles swapped. */
  | { type: "rematch"; id: number };

export type ServerMessage =
  | { type: "room"; room: RoomView }
  | { type: "ack"; id: number; ok: true }
  | { type: "ack"; id: number; ok: false; error: string }
  /** Sent just before the server closes the socket for good. */
  | { type: "fatal"; error: string };

/** WebSocket close codes after which the client must not reconnect. */
export const FATAL_CLOSE_CODES = {
  roomNotFound: 4404,
  roomFull: 4409,
  badRequest: 4400,
} as const;
