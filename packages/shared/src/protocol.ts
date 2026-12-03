import type { Language } from "./language.js";
import type { Problem } from "./problems.js";
import type { Action, Seat } from "./types.js";
import type { GameView } from "./view.js";

/**
 * Wire protocol between the browser and the game server.
 *
 * - POST /api/rooms with a CreateRoomRequest → CreateRoomResponse
 * - GET  /api/rooms/:id/ws?playerId=… upgrades to a WebSocket that carries
 *   ClientMessage (browser → server) and ServerMessage (server → browser) as JSON.
 */

export type GameMode = "solo" | "duo";

export type Ack<T> = { ok: true; data: T } | { ok: false; error: Problem };

/** Longest nickname, in characters. */
export const NICKNAME_MAX = 20;

/** Trims a nickname, drops control characters and collapses spaces. "" means none. */
export function cleanNickname(raw: string): string {
  return [...raw.replace(/[\p{C}]/gu, "").replace(/\s+/g, " ").trim()].slice(0, NICKNAME_MAX).join("").trim();
}

export interface SeatView {
  seat: Seat;
  isAi: boolean;
  /** Null for the AI and for a Gardener who has not chosen one yet. */
  nickname: string | null;
  /** Ready to start (the host starts the game instead). Always true for the AI. */
  ready: boolean;
  /** A human seat with nobody in it yet, or whose player dropped. */
  connected: boolean;
  occupied: boolean;
}

export interface RoomView {
  roomId: string;
  mode: GameMode;
  /** Language of the words and clues, chosen when the room was created. */
  language: Language;
  you: { seat: Seat };
  /** The Gardener who opened the room: sets up and starts each game. */
  host: Seat;
  seats: SeatView[];
  /** null in the lobby, before each game. */
  game: GameView | null;
  ai: { kind: "claude" | "practice"; thinking: boolean; error: Problem | null } | null;
  /**
   * The cards your partner has marked as maybes while they pick, shown live.
   * Empty unless your partner is picking. (Clue targets are never shared.)
   */
  partnerMarks: number[];
}

export interface CreateRoomRequest {
  mode: GameMode;
  /** Language of the words and clues for every game in this room. */
  language: Language;
  playerId: string;
  /** The creator's saved nickname, if any. */
  nickname?: string;
}

export type CreateRoomResponse = Ack<{ roomId: string }>;

export type ClientMessage =
  | { type: "action"; id: number; action: Action }
  /** Lobby: your nickname and whether you are ready. */
  | { type: "profile"; id: number; nickname: string; ready: boolean }
  /** Lobby, host only: the next game's settings. */
  | { type: "setup"; id: number; language: Language }
  /** Lobby, host only: starts the game once everyone is ready. */
  | { type: "start"; id: number }
  /** While you pick: the cards you marked as maybes, for your partner to see. */
  | { type: "marks"; id: number; cards: number[] }
  /** After a game: back to the lobby to set up the next one. */
  | { type: "toLobby"; id: number };

export type ServerMessage =
  | { type: "room"; room: RoomView }
  | { type: "ack"; id: number; ok: true }
  | { type: "ack"; id: number; ok: false; error: Problem }
  /** Sent just before the server closes the socket for good. */
  | { type: "fatal"; error: Problem };

/** WebSocket close codes after which the client must not reconnect. */
export const FATAL_CLOSE_CODES = {
  roomNotFound: 4404,
  roomFull: 4409,
  badRequest: 4400,
} as const;
