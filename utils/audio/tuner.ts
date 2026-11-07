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
  private silentSince: number | null = null;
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
    // The held pitch is re-measured against the new target on the next event.
  }

  reset(): void {
    this.tracker.reset();
    this.target = null;
    this.clearLock();
    this.silentSince = null;
    this.lastRms = 0;
    this.lastOnset = -Infinity;
    this.reading = { locked: false };
  }

  /** Feeds one pitch event (`now` in ms) and returns the reading to show. */
  process(sample: PitchSample, now: number): TunerReading {
    if (sample.rms > ONSET_RATIO * this.lastRms) this.lastOnset = now;
    this.lastRms = sample.rms;

    if (sample.rms < SILENCE_THRESHOLD) {
      if (this.silentSince == null) this.silentSince = now;
      if (now - this.silentSince >= FADE_OUT_MS) {
        this.tracker.reset();
        this.target = null;
        this.clearLock();
        this.reading = { locked: false };
      } else if (this.reading.locked || this.lockSince != null) {
        // A new attack has to qualify for IN TUNE again.
        this.clearLock();
        this.reading = { ...this.reading, locked: false };
      }
      return this.reading;
    }
    this.silentSince = null;

    const confident = sample.frequency != null && sample.clarity >= this.instrument.minClarity;
    let frequency = sample.frequency;
    if (
      frequency != null &&
      confident &&
      this.mode === "strings" &&
      now - this.lastOnset >= ONSET_GRACE_MS
    ) {
      frequency = this.foldOctave(frequency);
    }
    const hz = this.tracker.update(frequency, confident);
    if (hz == null) return this.reading;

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

    // Only a fresh, confident detection may advance or reset the lock: a single miss (the held
    // pitch is still shown) keeps whatever lock state was in progress instead of flickering.
    if (confident) this.updateLock(key, reading.cents!, now);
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

  private clearLock(): void {
    this.lockKey = null;
    this.lockSince = null;
    this.locked = false;
  }
}
