import type { GardenRoomObject } from "./durable/gardenRoom.js";
import type { Guard } from "./durable/guard.js";

/** Bindings and variables from wrangler.jsonc, plus secrets (.dev.vars locally). */
export interface Env {
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace<GardenRoomObject>;
  GUARD: DurableObjectNamespace<Guard>;
  /** Secret: `wrangler secret put ANTHROPIC_API_KEY`. */
  ANTHROPIC_API_KEY?: string;
  AI_MODE?: string;
  AI_CLUE_MODEL?: string;
  AI_CLUE_EFFORT?: string;
  AI_SEEKER_MODEL?: string;
  AI_SEEKER_EFFORT?: string;
  AI_MAX_CALLS_PER_DAY?: string;
  AI_MAX_CALLS_PER_ROOM?: string;
  SOLO_ROOMS_PER_VISITOR_PER_HOUR?: string;
  ROOMS_PER_VISITOR_PER_HOUR?: string;
}

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";
const EFFORTS: readonly Effort[] = ["low", "medium", "high", "xhigh", "max"];

export interface ModelChoice {
  model: string;
  effort: Effort;
}

export interface Settings {
  aiMode: "claude" | "practice";
  apiKey: string | undefined;
  /** The model that gives clues (the harder job). */
  clue: ModelChoice;
  /** The model that picks cards. */
  seeker: ModelChoice;
  /** Claude API requests allowed per UTC day, across all rooms. */
  aiMaxCallsPerDay: number;
  /** Claude API requests allowed in one room, across all its games. */
  aiMaxCallsPerRoom: number;
  /** New Solo rooms one visitor (IP address) may open per hour. */
  soloRoomsPerVisitorPerHour: number;
  /** New rooms of any kind one visitor may open per hour. */
  roomsPerVisitorPerHour: number;
}

function effort(value: string | undefined): Effort {
  return EFFORTS.includes(value as Effort) ? (value as Effort) : "medium";
}

function count(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return value !== undefined && value !== "" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

export function readSettings(env: Partial<Env>): Settings {
  const aiMode =
    env.AI_MODE === "claude" || env.AI_MODE === "practice"
      ? env.AI_MODE
      : env.ANTHROPIC_API_KEY
        ? "claude"
        : "practice";
  return {
    aiMode,
    apiKey: env.ANTHROPIC_API_KEY || undefined,
    clue: { model: env.AI_CLUE_MODEL || "claude-sonnet-5-5", effort: effort(env.AI_CLUE_EFFORT) },
    seeker: { model: env.AI_SEEKER_MODEL || "claude-haiku-5-5", effort: effort(env.AI_SEEKER_EFFORT) },
    aiMaxCallsPerDay: count(env.AI_MAX_CALLS_PER_DAY, 150),
    aiMaxCallsPerRoom: count(env.AI_MAX_CALLS_PER_ROOM, 40),
    soloRoomsPerVisitorPerHour: count(env.SOLO_ROOMS_PER_VISITOR_PER_HOUR, 5),
    roomsPerVisitorPerHour: count(env.ROOMS_PER_VISITOR_PER_HOUR, 30),
  };
}
