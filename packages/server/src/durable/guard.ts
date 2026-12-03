import type { GameMode, Result } from "@clueflower/shared";
import { DurableObject } from "cloudflare:workers";
import { type Env, readSettings } from "../env.js";
import { DailyBudget, SlidingWindow } from "../limits.js";

const HOUR = 60 * 60 * 1000;

interface GuardState {
  rooms: Record<string, number[]>;
  soloRooms: Record<string, number[]>;
  ai: { day: string; used: number };
}

/**
 * One global instance that keeps the app-side budgets: rooms opened per
 * visitor per hour, and Claude API requests per day across all rooms.
 */
export class Guard extends DurableObject<Env> {
  private rooms = new SlidingWindow();
  private soloRooms = new SlidingWindow();
  private ai = new DailyBudget();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<GuardState>("state");
      if (saved) {
        this.rooms = new SlidingWindow(saved.rooms);
        this.soloRooms = new SlidingWindow(saved.soloRooms);
        this.ai = new DailyBudget(saved.ai.day, saved.ai.used);
      }
    });
  }

  /** `visitor` is a hash of the visitor's IP address, never the address itself. */
  async allowRoom(visitor: string, mode: GameMode): Promise<Result<null>> {
    const settings = readSettings(this.env);
    const now = Date.now();
    this.rooms.prune(HOUR, now);
    this.soloRooms.prune(HOUR, now);

    if (mode === "solo" && !this.soloRooms.tryHit(visitor, settings.soloRoomsPerVisitorPerHour, HOUR, now)) {
      await this.save();
      return { ok: false, error: "You have started a lot of games with Claude this hour. Take a short break and try again later." };
    }
    if (!this.rooms.tryHit(visitor, settings.roomsPerVisitorPerHour, HOUR, now)) {
      await this.save();
      return { ok: false, error: "Too many new gardens from your connection this hour. Try again later." };
    }
    await this.save();
    return { ok: true, value: null };
  }

  /** Reserves one Claude API request from today's budget. */
  async takeAiCall(): Promise<boolean> {
    const settings = readSettings(this.env);
    const ok = this.ai.tryTake(settings.aiMaxCallsPerDay, Date.now());
    await this.save();
    return ok;
  }

  private async save(): Promise<void> {
    const state: GuardState = {
      rooms: this.rooms.toJSON(),
      soloRooms: this.soloRooms.toJSON(),
      ai: { day: this.ai.day, used: this.ai.used },
    };
    await this.ctx.storage.put("state", state);
  }
}
