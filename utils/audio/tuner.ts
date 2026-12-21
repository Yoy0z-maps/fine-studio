import { Instrument, InstrumentString, nearestString } from "./instruments";
import { centsBetween, freqToNoteInfo } from "./note";
import { PitchTracker } from "./pitch";

// Turns expo-pcm-stream's per-hop pitch events into what the tuner screen shows: which string
// (or note) is being tuned, how far off it is, and whether it's IN TUNE. Kept free of React so
// it can be tested on its own.

/** "strings": tune the instrument's open strings; "chromatic": any note. */
export type TunerMode = "strings" | "chromatic";

/** One `onPitch` event from expo-pcm-stream. */
export type PitchSample = { frequency: number | null; clarity: number; rms: number };

export type TunerReading = {
  /** The smoothed detected frequency. */
  hz?: number;
  note?: string;
  octave?: number;
  /** Deviation from the target: the string being tuned, or the nearest note. */
  cents?: number;
  targetHz?: number;
  /** Strings mode: the number of the string being tuned. */
  stringNumber?: number;
  locked: boolean;
};

/** RMS below which a hop counts as silence (also the native detector's gate). */
export const SILENCE_THRESHOLD = 0.002;
const FADE_OUT_MS = 300; // the last reading stays up this long after the sound stops
const DROPOUT_MS = 120;
const ATTACK_MS = 85;
const SWITCH_CENTS = 35; // automatic string choice: hysteresis before moving to another string
/** IN TUNE once within this many cents for LOCK_MS... */
export const LOCK_ENTER_CENTS = 3;
const LOCK_MS = 400;
/** ...and it stays IN TUNE until the pitch strays further than this. */
export const LOCK_EXIT_CENTS = 6;
/** A hop this much louder than the one before is a new pluck (expo-pcm-stream uses the same). */
const ONSET_RATIO = 1.6;
/**
 * After a pluck nothing is folded for this long: the readings move to the new string once the
 * analysis window (up to 170 ms for a bass) has filled with it and two readings agree.
 */
const ONSET_GRACE_MS = 300;
/** Strings mode: a reading this close to an octave off the held note is that note (see foldOctave). */
const OCTAVE_CENTS = 35;

export class TunerEngine {
  private instrument: Instrument;
  private mode: TunerMode;
  private pinned: InstrumentString | null = null;
  private readonly tracker = new PitchTracker();
  private target: InstrumentString | null = null;
  private lockKey: string | null = null;
  private lockSince: number | null = null;
  private locked = false;
  private lastEvent = -Infinity;
  private lastValid = -Infinity;
  private noiseFloor = 0;
  private unvoicedHops = 0;
  private lastRms = 0;
  private lastOnset = -Infinity;
  private reading: TunerReading = { locked: false };

  constructor(instrument: Instrument, mode: TunerMode) {
    this.instrument = instrument;
    this.mode = mode;
  }

  /** Switches instrument or mode; the string choice goes back to automatic. */
  configure(instrument: Instrument, mode: TunerMode): void {
    this.instrument = instrument;
    this.mode = mode;
    this.pinned = null;
    this.reset();
  }

  /**
   * Tunes one string regardless of what's played (null: pick the nearest string automatically).
   * Needed when a string is detuned past halfway to its neighbor - a ukulele's G and A strings
   * are only a whole tone apart.
   */
  pinString(stringNumber: number | null): void {
    this.pinned =
      stringNumber == null
        ? null
        : (this.instrument.strings.find((s) => s.number === stringNumber) ?? null);
    this.target = null;
    this.clearLock();
    this.reading = { locked: false };
  }

  reset(): void {
    this.tracker.reset();
    this.target = null;
    this.clearLock();
    this.lastEvent = -Infinity;
    this.lastValid = -Infinity;
    this.noiseFloor = 0;
    this.unvoicedHops = 0;
    this.lastRms = 0;
    this.lastOnset = -Infinity;
    this.reading = { locked: false };
  }

  /** Feeds one pitch event (`now` in ms) and returns the reading to show. */
  process(sample: PitchSample, now: number): TunerReading {
    // Two readings separated by a suspended stream are not consecutive.
    if (now - this.lastEvent >= DROPOUT_MS) this.tracker.update(null);
    this.lastEvent = now;
    const age = now - this.lastValid;
    if (age >= FADE_OUT_MS && this.reading.hz != null) {
      this.tracker.reset();
      this.target = null;
      this.reading = { locked: false };
    }
    if (age >= DROPOUT_MS) this.release();

    const gate = this.inputGate(sample, age < DROPOUT_MS);
    const onset = sample.rms >= gate && sample.rms > ONSET_RATIO * this.lastRms;
    this.lastRms = sample.rms;
    if (onset) {
      this.lastOnset = now;
      this.release();
      this.tracker.update(null);
    }

    const { frequency, clarity } = sample;
    if (
      frequency == null || frequency <= 0 || !Number.isFinite(frequency) ||
      !(clarity >= this.instrument.minClarity && sample.rms >= gate)
    ) {
      this.tracker.update(null);
      if (sample.rms < SILENCE_THRESHOLD) this.release();
      else if (!this.locked) this.lockSince = null;
      return this.reading;
    }

    const pitch = this.mode === "strings" && now - this.lastOnset >= ONSET_GRACE_MS
      ? this.foldOctave(frequency)
      : frequency;
    const bowed = this.instrument.id === "violin" || this.instrument.id === "cello";
    const hz = this.tracker.update(pitch, bowed);
    if (hz == null) {
      this.release();
      return this.reading;
    }
    this.lastValid = now;

    let reading: TunerReading;
    let key: string;
    if (this.mode === "strings") {
      const target = this.pinned ?? this.pickString(hz);
      reading = {
        hz,
        note: target.name,
        octave: target.octave,
        cents: centsBetween(hz, target.frequency),
        targetHz: target.frequency,
        stringNumber: target.number,
        locked: false,
      };
      key = `string-${target.number}`;
    } else {
      const note = freqToNoteInfo(hz);
      reading = {
        hz,
        note: note.name,
        octave: note.octave,
        cents: note.cents,
        targetHz: note.targetFreq,
        locked: false,
      };
      key = `note-${note.midi}`;
    }

    // The display may lag a turning peg. Never lock on a stale smoothed value.
    if (now - this.lastOnset < ATTACK_MS ||
        Math.abs(centsBetween(pitch, reading.targetHz!)) > LOCK_EXIT_CENTS) {
      this.clearLock();
    } else {
      this.updateLock(key, reading.cents!, now);
    }
    reading.locked = this.locked;
    this.reading = reading;
    return reading;
  }

  /**
   * Strings mode: `freq` brought back to the held note if it is that note read an octave off. A
   * string's partials fade at different rates and the strings tuned before it keep ringing, so a
   * sustained note can read like that - a G with the D string still sounding reads as the G an
   * octave down, 200 cents under the A string. No instrument here has open strings an octave
   * apart, so a reading there is never another string. (Guitar strings do sit a twelfth and two
   * octaves apart, low E-B, A-high E and low E-high E, so those jumps are left to the detector.)
   */
  private foldOctave(freq: number): number {
    const held = this.tracker.current;
    if (held == null) return freq;
    if (Math.abs(centsBetween(freq, held * 2)) <= OCTAVE_CENTS) return freq / 2;
    if (Math.abs(centsBetween(freq, held / 2)) <= OCTAVE_CENTS) return freq * 2;
    return freq;
  }

  private pickString(hz: number): InstrumentString {
    const nearest = nearestString(this.instrument, hz);
    if (
      this.target == null ||
      Math.abs(nearest.cents) + SWITCH_CENTS < Math.abs(centsBetween(hz, this.target.frequency))
    ) {
      this.target = nearest.string;
    }
    return this.target;
  }

  private updateLock(key: string, cents: number, now: number): void {
    if (key !== this.lockKey) {
      this.lockKey = key;
      this.locked = false;
      this.lockSince = null;
    }
    const off = Math.abs(cents);
    if (this.locked) {
      if (off > LOCK_EXIT_CENTS) {
        this.locked = false;
        this.lockSince = null;
      }
      return;
    }
    if (off <= LOCK_ENTER_CENTS) {
      if (this.lockSince == null) this.lockSince = now;
      if (now - this.lockSince >= LOCK_MS) this.locked = true;
    } else {
      this.lockSince = null;
    }
  }

  private inputGate({ frequency, rms, clarity }: PitchSample, tracking: boolean): number {
    // Skip native window fill (up to eight hops) and short, unpitched attacks.
    // Learn upward only from unpitched sound. Follow a quieter room faster.
    this.unvoicedHops = frequency == null ? this.unvoicedHops + 1 : 0;
    if (rms < this.noiseFloor) {
      this.noiseFloor += 0.25 * (rms - this.noiseFloor);
    } else if (this.unvoicedHops > 8) {
      this.noiseFloor += 0.08 * (Math.min(rms, 0.02) - this.noiseFloor);
    }
    // A clear periodic signal can replace the background at the same level.
    // It still needs two matching pitches and the full lock interval.
    if (clarity >= 0.95) return SILENCE_THRESHOLD;
    // A decaying string needs less headroom than a new detection.
    return Math.max(SILENCE_THRESHOLD, this.noiseFloor * (tracking ? 1.1 : 1.6));
  }

  private release(): void {
    this.clearLock();
    if (this.reading.locked) this.reading = { ...this.reading, locked: false };
  }

  private clearLock(): void {
    this.lockKey = null;
    this.lockSince = null;
    this.locked = false;
  }
}
