// Pitch detection itself runs natively (expo-pcm-stream: McLeod Pitch Method on a continuously
// high-passed stream, refined to the fundamental partial); this file only smooths its per-hop
// readings for display.

// Adaptive smoothing: snaps instantly on a genuine note change (confirmed across two
// consecutive readings so a single stray frame can't flicker the display), and gently
// smooths small jitter/vibrato while a note is held so the reading doesn't wobble.
// The first reading after silence is confirmed the same way: room noise produces scattered,
// low-clarity detections that rarely agree twice in a row, while a played note does within
// one extra hop (~21 ms).
const JUMP_CENTS = 50; // half a semitone - past this it's "a different note", not jitter
const CONFIRM_CENTS = 20; // how tightly two consecutive jump candidates must agree
// Smooth in cents so equal upward and downward excursions have equal weight.
function gain(delta: number): number {
  if (delta <= 2) return 0.12;
  if (delta <= 8) return 0.3;
  if (delta <= 25) return 0.55;
  return 0.8;
}

export class PitchTracker {
  private smoothedFreq: number | null = null;
  private previous = 0;
  private older = 0;
  private pendingFreq: number | null = null;

  /** Only return an accepted measurement. The engine owns the display hold time. */
  update(freq: number | null, bowed = false): number | null {
    if (freq == null) {
      this.pendingFreq = null;
      this.older = this.previous = this.smoothedFreq ?? 0;
      return null;
    }
    if (this.smoothedFreq != null) {
      if (Math.abs(1200 * Math.log2(freq / this.smoothedFreq)) <= JUMP_CENTS) {
        // Median of three rejects one-hop spikes before applying the faster gains.
        const median = Math.max(Math.min(this.older, this.previous),
          Math.min(freq, Math.max(this.older, this.previous)));
        this.older = this.previous;
        this.previous = freq;
        const delta = 1200 * Math.log2(median / this.smoothedFreq);
        const weight = gain(Math.abs(delta));
        this.pendingFreq = null;
        this.smoothedFreq *= 2 ** (((bowed ? Math.min(weight, 0.26) : weight) * delta) / 1200);
        return this.smoothedFreq;
      }
    }
    if (
      this.pendingFreq != null &&
      Math.abs(1200 * Math.log2(freq / this.pendingFreq)) <= CONFIRM_CENTS
    ) {
      this.older = this.previous = this.smoothedFreq = freq;
      this.pendingFreq = null;
      return freq;
    }
    this.pendingFreq = freq;
    return null;
  }

  get current(): number | null {
    return this.smoothedFreq;
  }

  reset(): void {
    this.smoothedFreq = null;
    this.pendingFreq = null;
  }
}
