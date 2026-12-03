import { type CreateRoomRequest, type CreateRoomResponse, problem } from "@clueflower/shared";

export async function createRoom(req: CreateRoomRequest): Promise<CreateRoomResponse> {
  try {
    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(req),
    });
    return (await res.json()) as CreateRoomResponse;
  } catch {
    return { ok: false, error: problem("serverDown") };
  }
}
