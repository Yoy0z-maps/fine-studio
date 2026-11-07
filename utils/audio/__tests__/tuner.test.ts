import { INSTRUMENTS } from "../instruments";
import { TunerEngine, type TunerReading } from "../tuner";

const HOP_MS = (1024 / 48000) * 1000; // one pitch event per 1024-sample hop at 48 kHz
const G3 = 196;

type Feed = { rms?: number; decay?: number; clarity?: number };

/** Feeds `hops` events at `hz` (null: no pitch), the level decaying by `decay` per hop. */
function feed(engine: TunerEngine, clock: { now: number; rms: number }, hz: number | null, hops: number, opts: Feed = {}) {
  if (opts.rms != null) clock.rms = opts.rms;
  let reading: TunerReading = { locked: false };
  for (let i = 0; i < hops; i++) {
    reading = engine.process({ frequency: hz, clarity: opts.clarity ?? 0.95, rms: clock.rms }, clock.now);
    clock.now += HOP_MS;
    clock.rms *= opts.decay ?? 0.98;
  }
  return reading;
}

function setup(mode: "strings" | "chromatic" = "strings") {
  return { engine: new TunerEngine(INSTRUMENTS.guitar, mode), clock: { now: 0, rms: 0 } };
}

describe("TunerEngine strings mode", () => {
  it("shows the plucked string and how far off it is", () => {
    const { engine, clock } = setup();
    const reading = feed(engine, clock, G3 * 2 ** (10 / 1200), 10, { rms: 0.2 });
    expect(reading.stringNumber).toBe(3);
    expect(reading.cents).toBeCloseTo(10, 1);
  });

  it("keeps a ringing G string when it reads an octave low", () => {
    // A G with the D string still sounding repeats at half its pitch: MPM can read G2.
    const { engine, clock } = setup();
    feed(engine, clock, G3, 30, { rms: 0.2 });
    const reading = feed(engine, clock, G3 / 2, 40);
    expect(reading.stringNumber).toBe(3);
    expect(reading.cents).toBeCloseTo(0, 1);
  });

  it("keeps a ringing string when it reads an octave high", () => {
    // The body drains a G string's fundamental within a fraction of a second.
    const { engine, clock } = setup();
    feed(engine, clock, G3, 30, { rms: 0.2 });
    const reading = feed(engine, clock, G3 * 2, 40);
    expect(reading.stringNumber).toBe(3);
    expect(reading.cents).toBeCloseTo(0, 1);
  });

  it("follows an octave jump that comes with a new pluck", () => {
    const { engine, clock } = setup();
    feed(engine, clock, 98, 30, { rms: 0.2 }); // a G an octave down: nearest the A string
    feed(engine, clock, 98, 30, { rms: 0.02 });
    const reading = feed(engine, clock, G3, 20, { rms: 0.2 }); // plucked: 10x louder
    expect(reading.stringNumber).toBe(3);
    expect(reading.cents).toBeCloseTo(0, 1);
  });

  it("follows a string a twelfth up after a new pluck", () => {
    const { engine, clock } = setup();
    feed(engine, clock, 82.41, 30, { rms: 0.2 }); // low E
    const reading = feed(engine, clock, 246.94, 20, { rms: 0.3 }); // B: 3x the low E
    expect(reading.stringNumber).toBe(2);
  });

  it("leaves twelfths between strings to the detector when there is no new pluck", () => {
    // Low E and B are a twelfth apart: a ringing B taking over is the B string, not an error.
    const { engine, clock } = setup();
    feed(engine, clock, 82.41, 30, { rms: 0.2 });
    const reading = feed(engine, clock, 246.94, 20);
    expect(reading.stringNumber).toBe(2);
  });

  it("keeps a pinned string's reading in its octave", () => {
    const { engine, clock } = setup();
    engine.pinString(3);
    feed(engine, clock, G3, 30, { rms: 0.2 });
    const reading = feed(engine, clock, G3 / 2, 40);
    expect(reading.stringNumber).toBe(3);
    expect(Math.abs(reading.cents!)).toBeLessThan(1);
  });

  it("comes IN TUNE and clears after silence", () => {
    const { engine, clock } = setup();
    expect(feed(engine, clock, G3, 30, { rms: 0.2 }).locked).toBe(true);
    const reading = feed(engine, clock, null, 20, { rms: 0.0005, decay: 1 });
    expect(reading.locked).toBe(false);
    expect(reading.hz).toBeUndefined();
  });
});

describe("TunerEngine chromatic mode", () => {
  it("follows an octave change", () => {
    const { engine, clock } = setup("chromatic");
    feed(engine, clock, G3, 30, { rms: 0.2 });
    const reading = feed(engine, clock, G3 / 2, 10);
    expect(reading.note).toBe("G");
    expect(reading.octave).toBe(2);
  });
});
