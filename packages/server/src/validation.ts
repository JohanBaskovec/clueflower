import { z } from "zod";

/** Runtime checks for everything that arrives from a browser. */

const RoleSchema = z.enum(["clueGiver", "seeker"]);

export const CreateRoomSchema = z.object({
  mode: z.enum(["solo", "duo"]),
  role: RoleSchema,
  playerId: z.string().min(8).max(64),
});

const ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("giveClue"), word: z.string().max(40), count: z.number().int() }),
  z.object({ type: z.literal("guess"), index: z.number().int() }),
  z.object({ type: z.literal("endGuessing") }),
]);

export const ClientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("action"), id: z.number().int(), action: ActionSchema }),
  z.object({ type: z.literal("rematch"), id: z.number().int() }),
]);
