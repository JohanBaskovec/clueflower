/** Counts events per key within a rolling time window. Serializable for storage. */
export class SlidingWindow {
  constructor(private hits: Record<string, number[]> = {}) {}

  /** Records a hit and returns true, or returns false if the key is at its limit. */
  tryHit(key: string, limit: number, windowMs: number, now: number): boolean {
    const recent = (this.hits[key] ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      this.hits[key] = recent;
      return false;
    }
    recent.push(now);
    this.hits[key] = recent;
    return true;
  }

  /** Drops keys with no hits inside the window, so storage stays small. */
  prune(windowMs: number, now: number): void {
    for (const [key, times] of Object.entries(this.hits)) {
      const recent = times.filter((t) => now - t < windowMs);
      if (recent.length) this.hits[key] = recent;
      else delete this.hits[key];
    }
  }

  toJSON(): Record<string, number[]> {
    return this.hits;
  }
}

/** A counter that resets at midnight UTC. */
export class DailyBudget {
  constructor(
    public day = "",
    public used = 0,
  ) {}

  tryTake(limit: number, now: number): boolean {
    const today = new Date(now).toISOString().slice(0, 10);
    if (today !== this.day) {
      this.day = today;
      this.used = 0;
    }
    if (this.used >= limit) return false;
    this.used += 1;
    return true;
  }
}
