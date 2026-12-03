import type { RoomView, Seat } from "@clueflower/shared";
import type { Messages, Name } from "./i18n/messages.js";

/** How to refer to a Gardener: their nickname, Claude, or the practice bot. */
export function nameOf(room: RoomView, seat: Seat, t: Messages): Name {
  const view = room.seats.find((s) => s.seat === seat);
  if (view?.isAi) return room.ai?.kind === "claude" ? t.names.claude : t.names.practice;
  if (view?.nickname) return t.nickname(view.nickname);
  return seat === room.you.seat ? t.names.you : t.names.partner;
}

export const partnerSeat = (room: RoomView): Seat => (room.you.seat === "a" ? "b" : "a");

/** How to refer to the other Gardener. */
export const partnerName = (room: RoomView, t: Messages): Name => nameOf(room, partnerSeat(room), t);
