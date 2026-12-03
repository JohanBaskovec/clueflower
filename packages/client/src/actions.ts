import type { Action } from "@clueflower/shared";
import { socket } from "./socket.js";

/** Sends a move to the server. Resolves to an error message, or null on success. */
export async function sendAction(action: Action): Promise<string | null> {
  try {
    const res = await socket.timeout(5000).emitWithAck("game:action", action);
    return res.ok ? null : res.error;
  } catch {
    return "The garden server did not answer. Try again.";
  }
}

export async function requestRematch(): Promise<string | null> {
  try {
    const res = await socket.timeout(5000).emitWithAck("game:rematch");
    return res.ok ? null : res.error;
  } catch {
    return "The garden server did not answer. Try again.";
  }
}
