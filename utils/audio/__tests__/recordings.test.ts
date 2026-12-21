import { INSTRUMENTS, type InstrumentId } from "../instruments";
import { TunerEngine } from "../tuner";
import recordings from "./recordings.json";

// Real audio replayed through expo-pcm-stream. See recordings.md for provenance.
// The note labels identify strings, not cent-accurate references.
describe("recorded open strings at 48 kHz", () => {
  it.each(Object.entries(recordings))("%s", (key, frames) => {
    const [id, note, window] = key.split("-");
    const instrument = INSTRUMENTS[id as InstrumentId];
    expect(instrument.windowSize).toBe(Number(window));
    const engine = new TunerEngine(instrument, "strings");
    const readings = frames.map(([hz, clarity, rms], i) =>
      engine.process({ frequency: hz || null, clarity, rms }, (i * 1024 * 1000) / 48000)
    );
    const first = readings.findIndex((r) => r.hz != null);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThanOrEqual(instrument.windowSize / 1024 + 2);
    const visible = readings.filter((r) => r.hz != null);
    expect(visible.length).toBeGreaterThan(frames.length * 0.7);
    expect(new Set(visible.map((r) => r.note! + r.octave))).toEqual(new Set([note]));
    expect(visible.every((r) => !r.locked || Math.abs(r.cents!) <= 6)).toBe(true);
    if (key === "guitar-A2-4096") expect(visible.some((r) => r.locked)).toBe(true);
    if (key === "ukulele-C4-2048") expect(visible.some((r) => r.locked)).toBe(false);
  });
});
