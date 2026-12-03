import type { ClientToServerEvents, ServerToClientEvents } from "@clueflower/shared";
import { io, type Socket } from "socket.io-client";

export type ClueflowerSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * In development Vite proxies /socket.io to the game server, so the default
 * same-origin URL works. In production, set VITE_SERVER_URL at build time.
 */
const url: string | undefined = import.meta.env.VITE_SERVER_URL || undefined;

export const socket: ClueflowerSocket = url ? io(url) : io();
