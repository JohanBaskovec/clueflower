import type { RoomView } from "@clueflower/shared";
import type { Messages, Name } from "./i18n/messages.js";

/** How to refer to the other Gardener: Claude, the practice bot, or your partner. */
export function partnerName(room: RoomView, t: Messages): Name {
  const partner = room.seats.find((s) => s.seat !== room.you.seat);
  if (partner?.isAi) return room.ai?.kind === "claude" ? t.names.claude : t.names.practice;
  return t.names.partner;
}
