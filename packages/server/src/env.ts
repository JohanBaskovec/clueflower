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
  AI_MODEL?: string;
  AI_EFFORT?: string;
  AI_MAX_CALLS_PER_DAY?: string;
  AI_MAX_CALLS_PER_ROOM?: string;
  SOLO_ROOMS_PER_VISITOR_PER_HOUR?: string;
  ROOMS_PER_VISITOR_PER_HOUR?: string;
}

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";
const EFFORTS: readonly Effort[] = ["low", "medium", "high", "xhigh", "max"];

export interface Settings {
  aiMode: "claude" | "practice";
  apiKey: string | undefined;
  model: string;
  effort: Effort;
  /** Claude API requests allowed per UTC day, across all rooms. */
  aiMaxCallsPerDay: number;
  /** Claude API requests allowed in one room, across all its games. */
  aiMaxCallsPerRoom: number;
  /** New Solo rooms one visitor (IP address) may open per hour. */
  soloRoomsPerVisitorPerHour: number;
  /** New rooms of any kind one visitor may open per hour. */
  roomsPerVisitorPerHour: number;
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
    model: env.AI_MODEL || "claude-opus-5-5",
    effort: EFFORTS.includes(env.AI_EFFORT as Effort) ? (env.AI_EFFORT as Effort) : "medium",
    aiMaxCallsPerDay: count(env.AI_MAX_CALLS_PER_DAY, 150),
    aiMaxCallsPerRoom: count(env.AI_MAX_CALLS_PER_ROOM, 40),
    soloRoomsPerVisitorPerHour: count(env.SOLO_ROOMS_PER_VISITOR_PER_HOUR, 5),
    roomsPerVisitorPerHour: count(env.ROOMS_PER_VISITOR_PER_HOUR, 30),
  };
}
