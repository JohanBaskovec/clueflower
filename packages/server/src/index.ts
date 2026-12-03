import { createServer } from "node:http";
import type { ClientToServerEvents, ServerToClientEvents } from "@clueflower/shared";
import { Server } from "socket.io";
import { createAiGardener } from "./ai/index.js";
import { config } from "./config.js";
import { type Room, RoomManager } from "./rooms.js";

interface SocketData {
  roomId?: string;
  playerId?: string;
}

const httpServer = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "text/plain" }).end("ok");
    return;
  }
  res.writeHead(404).end();
});

const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(
  httpServer,
  { cors: { origin: config.clientOrigins } },
);

/** Sends every connected Gardener the view their role allows, never more. */
function broadcast(room: Room): void {
  for (const role of ["clueGiver", "seeker"] as const) {
    const view = rooms.roomViewFor(room, role);
    for (const socketId of room.seats[role].sockets) {
      io.to(socketId).emit("room:update", view);
    }
  }
}

const ai = createAiGardener();
const rooms = new RoomManager({ ai, onChange: broadcast });

io.on("connection", (socket) => {
  socket.on("room:create", (req, ack) => {
    const result = rooms.createRoom(req);
    ack(result.ok ? { ok: true, data: { roomId: result.value.id } } : result);
  });

  socket.on("room:join", ({ roomId, playerId }, ack) => {
    if (socket.data.roomId) rooms.leave(socket.data.roomId, socket.id);
    const result = rooms.join(roomId, playerId, socket.id);
    if (!result.ok) return ack(result);
    socket.data.roomId = result.value.room.id;
    socket.data.playerId = playerId;
    ack({ ok: true, data: rooms.roomViewFor(result.value.room, result.value.role) });
  });

  socket.on("game:action", (action, ack) => {
    const { roomId, playerId } = socket.data;
    if (!roomId || !playerId) return ack({ ok: false, error: "Join a room first." });
    const result = rooms.act(roomId, playerId, action);
    ack(result.ok ? { ok: true, data: null } : result);
  });

  socket.on("game:rematch", (ack) => {
    const { roomId, playerId } = socket.data;
    if (!roomId || !playerId) return ack({ ok: false, error: "Join a room first." });
    const result = rooms.rematch(roomId, playerId);
    ack(result.ok ? { ok: true, data: null } : result);
  });

  socket.on("disconnect", () => {
    if (socket.data.roomId) rooms.leave(socket.data.roomId, socket.id);
  });
});

// Clear rooms idle for 6 hours, checked every 10 minutes.
setInterval(() => rooms.sweep(6 * 60 * 60 * 1000), 10 * 60 * 1000).unref();

httpServer.listen(config.port, () => {
  console.log(`Clueflower server on http://localhost:${config.port}`);
  console.log(
    ai.kind === "claude"
      ? `AI Gardener: Claude (${config.ai.model}, effort ${config.ai.effort})`
      : "AI Gardener: practice bot (set ANTHROPIC_API_KEY to play with Claude)",
  );
});
