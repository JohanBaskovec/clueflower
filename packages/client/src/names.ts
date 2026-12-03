import type { RoomView, Seat } from "@clueflower/shared";

/** How to refer to the other Gardener: "Claude", "The practice bot" or "Your partner". */
export function partnerName(room: RoomView): { name: string; Name: string } {
  const partner = room.seats.find((s) => s.seat !== room.you.seat);
  if (partner?.isAi) {
    return room.ai?.kind === "claude"
      ? { name: "Claude", Name: "Claude" }
      : { name: "the practice bot", Name: "The practice bot" };
  }
  return { name: "your partner", Name: "Your partner" };
}

/** "You" or the partner's name, for a seat. */
export function who(room: RoomView, seat: Seat): { name: string; Name: string } {
  return seat === room.you.seat ? { name: "you", Name: "You" } : partnerName(room);
}
