import { shuffled } from "@/utils/shuffle";

/**
 * Draws questions like cards: every item comes up once before any repeats, and a reshuffle never
 * puts the last item drawn first, so the same question doesn't come twice in a row.
 */
export class Deck<T> {
  private queue: T[] = [];
  private last: T | undefined;

  constructor(
    private readonly items: readonly T[],
    private readonly random: () => number = Math.random
  ) {}

  get size(): number {
    return this.items.length;
  }

  draw(): T | undefined {
    if (this.items.length === 0) return undefined;
    if (this.queue.length === 0) {
      this.queue = shuffled(this.items, this.random);
      if (this.queue.length > 1 && this.queue[0] === this.last) {
        const swap = 1 + Math.floor(this.random() * (this.queue.length - 1));
        [this.queue[0], this.queue[swap]] = [this.queue[swap], this.queue[0]];
      }
    }
    this.last = this.queue.shift();
    return this.last;
  }
}

/** Picks up to `count` distinct items, taking from each bucket in turn before filling at random. */
export function pickSpread<T>(
  buckets: readonly (readonly T[])[],
  everything: readonly T[],
  count: number,
  key: (item: T) => string,
  random: () => number = Math.random
): T[] {
  const picked: T[] = [];
  const seen = new Set<string>();
  const take = (pool: readonly T[], limit: number) => {
    for (const item of shuffled(pool, random)) {
      if (picked.length >= count || limit <= 0) return;
      const id = key(item);
      if (seen.has(id)) continue;
      seen.add(id);
      picked.push(item);
      limit--;
    }
  };
  for (const bucket of buckets) take(bucket, 1);
  take(everything, count);
  return picked;
}
