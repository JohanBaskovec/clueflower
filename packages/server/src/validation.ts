import { LANGUAGES } from "@clueflower/shared";
import { z } from "zod";

/** Runtime checks for everything that arrives from a browser. */

export const CreateRoomSchema = z.object({
  mode: z.enum(["solo", "duo"]),
  // Older clients send no language: their rooms are English.
  language: z.enum(LANGUAGES).default("en"),
  playerId: z.string().min(8).max(64),
  nickname: z.string().max(100).optional(),
});

const ActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("giveClue"), word: z.string().max(40), targets: z.array(z.number().int()).max(25) }),
  z.object({ type: z.literal("guess"), index: z.number().int() }),
  z.object({ type: z.literal("endGuessing") }),
  z.object({ type: z.literal("pass") }),
]);

export const ClientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("action"), id: z.number().int(), action: ActionSchema }),
  z.object({ type: z.literal("profile"), id: z.number().int(), nickname: z.string().max(100), ready: z.boolean() }),
  z.object({ type: z.literal("setup"), id: z.number().int(), language: z.enum(LANGUAGES) }),
  z.object({ type: z.literal("start"), id: z.number().int() }),
  z.object({ type: z.literal("marks"), id: z.number().int(), cards: z.array(z.number().int()).max(25) }),
  z.object({ type: z.literal("toLobby"), id: z.number().int() }),
]);
