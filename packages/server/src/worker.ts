import { type CreateRoomResponse, problem } from "@clueflower/shared";
import type { Env } from "./env.js";
import { CreateRoomSchema } from "./validation.js";

export { GardenRoomObject } from "./durable/gardenRoom.js";
export { Guard } from "./durable/guard.js";

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O
const ROOM_PATH = /^\/api\/rooms\/([A-Za-z]{4})\/ws$/;


function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

function randomRoomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (b) => ROOM_ALPHABET[b % ROOM_ALPHABET.length]).join("");
}

/** A SHA-256 of the visitor's IP, so the rate limiter never stores raw addresses. */
async function visitorKey(request: Request): Promise<string> {
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`clueflower:${ip}`));
  return Array.from(new Uint8Array(digest).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function createRoom(request: Request, env: Env): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: problem("invalidRequest") } satisfies CreateRoomResponse, 400);
  }
  const parsed = CreateRoomSchema.safeParse(body);
  if (!parsed.success) return json({ ok: false, error: problem("invalidRequest") } satisfies CreateRoomResponse, 400);

  const guard = env.GUARD.get(env.GUARD.idFromName("global"));
  const allowed = await guard.allowRoom(await visitorKey(request), parsed.data.mode);
  if (!allowed.ok) return json({ ok: false, error: allowed.error } satisfies CreateRoomResponse, 429);

  for (let attempt = 0; attempt < 5; attempt++) {
    const roomId = randomRoomId();
    const room = env.ROOMS.get(env.ROOMS.idFromName(roomId));
    const created = await room.init(roomId, parsed.data);
    if (created.ok) return json({ ok: true, data: { roomId } } satisfies CreateRoomResponse);
  }
  return json({ ok: false, error: problem("noFreeCode") } satisfies CreateRoomResponse, 503);
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/rooms") {
      if (request.method !== "POST") return json({ ok: false, error: problem("invalidRequest") }, 405);
      return createRoom(request, env);
    }

    const match = ROOM_PATH.exec(url.pathname);
    if (match) {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return new Response("Expected a WebSocket upgrade.", { status: 426 });
      }
      const roomId = (match[1] as string).toUpperCase();
      return env.ROOMS.get(env.ROOMS.idFromName(roomId)).fetch(request);
    }

    if (url.pathname.startsWith("/api/")) return json({ ok: false, error: problem("invalidRequest") }, 404);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
