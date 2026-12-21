import { GAME_LEVELS } from "@/types/game";
import { getChordPool, gradeChord, makeChordQuestion } from "@/utils/game/chordGame";
import { Deck } from "@/utils/game/deck";
import {
  getScalePool,
  gradeScale,
  makeScaleQuestion,
  noteKey,
  scaleNames,
  scaleNotePitchClass,
  scalePitchClasses,
} from "@/utils/game/scaleGame";
import { mod12 } from "@/utils/music/noteNames";

// Deterministic randomness, so a failure reproduces.
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe("chord game", () => {
  it("level 1 is the eight open chords", () => {
    expect(getChordPool(1).map((c) => c.label).sort()).toEqual(
      ["A", "Am", "C", "D", "Dm", "E", "Em", "G"].sort()
    );
  });

  it.each(GAME_LEVELS)("level %i grows on the one before and grades every data shape correct", (level) => {
    const pool = getChordPool(level);
    expect(pool.length).toBeGreaterThanOrEqual(8);
    if (level > 1) {
      const previous = new Set(getChordPool((level - 1) as typeof level).map((c) => c.id));
      expect(pool.length).toBeGreaterThan(previous.size);
    }
    for (const candidate of pool) {
      const question = makeChordQuestion(candidate, pool, seeded(1));
      for (const voicing of candidate.voicings) {
        expect(gradeChord(question, voicing.frets).correct).toBe(true);
      }
    }
  });

  it.each(GAME_LEVELS)("level %i never offers two right answers", (level) => {
    const pool = getChordPool(level);
    const byId = new Map(pool.map((c) => [c.id, c]));
    const random = seeded(level);
    for (let round = 0; round < 3; round++) {
      for (const candidate of pool) {
        const { options } = makeChordQuestion(candidate, pool, random);
        expect(options).toHaveLength(4);
        expect(options.filter((o) => o.id === candidate.id)).toHaveLength(1);
        expect(new Set(options.map((o) => o.label)).size).toBe(4);
        const sameNotes = options.filter((o) => byId.get(o.id)!.pitchKey === candidate.pitchKey);
        expect(sameNotes).toHaveLength(1);
      }
    }
  });

  it("shows only shapes within the level's frets", () => {
    for (const level of GAME_LEVELS) {
      for (const candidate of getChordPool(level)) {
        for (const voicing of candidate.shownVoicings) {
          expect(Math.max(...voicing.frets)).toBeLessThanOrEqual(level === 5 ? 12 : level === 4 ? 7 : 5);
        }
      }
    }
  });
});

describe("scale game", () => {
  it.each(GAME_LEVELS)("level %i has varied answers and correct transposed patterns", (level) => {
    const pool = getScalePool(level);
    expect(new Set(pool.candidates.map((c) => `${c.scaleType}:${c.rootPc}`)).size).toBeGreaterThanOrEqual(4);
    for (const candidate of pool.candidates) {
      const inScale = new Set(scalePitchClasses(candidate.scaleType, candidate.rootPc));
      for (const note of candidate.notes) {
        const pc = scaleNotePitchClass(note.string, note.fret);
        expect(inScale.has(pc)).toBe(true);
        expect(note.root).toBe(pc === candidate.rootPc);
        if (candidate.scaleType === "blues") expect(note.blue).toBe(pc === mod12(candidate.rootPc + 6));
        expect(note.fret).toBeGreaterThanOrEqual(0);
        expect(note.fret).toBeLessThanOrEqual(17);
      }
      // Every string has notes and the box spans a hand's width.
      expect(new Set(candidate.notes.map((n) => n.string)).size).toBe(6);
      const frets = candidate.notes.map((n) => n.fret);
      expect(Math.max(...frets) - Math.min(...frets)).toBeLessThanOrEqual(5);
    }
  });

  it("covers every pattern of every scale from level 2", () => {
    expect(getScalePool(2).candidates).toHaveLength(20);
    expect(getScalePool(4).candidates).toHaveLength(4 * 12 * 5);
  });

  it.each(GAME_LEVELS)("level %i options hold exactly one answer", (level) => {
    const pool = getScalePool(level);
    const random = seeded(level + 10);
    for (const candidate of pool.candidates) {
      const question = makeScaleQuestion(candidate, pool, random);
      expect(question.options).toHaveLength(4);
      expect(new Set(question.options.map((o) => o.label)).size).toBe(4);
      expect(question.options.filter((o) => o.label === question.label)).toHaveLength(1);
      if (!pool.hints) {
        // Without colored roots a relative scale (same notes) would also be right.
        const answerSet = [...question.pitchClasses].sort().join();
        for (const option of question.options) {
          if (option.label === question.label) continue;
          const [type, root] = option.id.split(":");
          const set = scalePitchClasses(type as never, Number(root)).sort().join();
          expect(set).not.toBe(answerSet);
        }
      }
    }
  });

  it("grades a pattern by its notes", () => {
    const pool = getScalePool(2);
    const question = makeScaleQuestion(pool.candidates[0], pool, seeded(3));
    const all = new Set(question.notes.map((n) => noteKey(n.string, n.fret)));
    expect(gradeScale(question, all).correct).toBe(true);

    const missing = new Set(all);
    missing.delete([...all][0]);
    expect(gradeScale(question, missing).missed).toHaveLength(1);
    expect(gradeScale(question, missing).correct).toBe(false);

    // A note outside the scale is wrong.
    const outside = new Set(all);
    const first = question.notes[0];
    let fret = first.fret + 1;
    while (question.pitchClasses.includes(scaleNotePitchClass(first.string, fret))) fret++;
    outside.add(noteKey(first.string, fret));
    expect(gradeScale(question, outside).wrong).toHaveLength(1);
  });
});

describe("Deck", () => {
  it("deals everything before repeating and never twice in a row", () => {
    const deck = new Deck([1, 2, 3, 4], seeded(7));
    let last: number | undefined;
    for (let round = 0; round < 25; round++) {
      const seen = new Set<number>();
      for (let i = 0; i < 4; i++) {
        const card = deck.draw()!;
        expect(card).not.toBe(last);
        seen.add(card);
        last = card;
      }
      expect(seen.size).toBe(4);
    }
  });
});

describe("scale names", () => {
  it("writes the type once after both roots on the enharmonic boundary", () => {
    expect(scaleNames("major", 7)).toEqual(["G Major"]);
    expect(scaleNames("major", 6)).toEqual(["F#", "Gb Major"]);
    expect(scaleNames("pentatonic", 1)).toEqual(["C#", "Db Pentatonic"]);
    expect(scaleNames("minor", 3)).toEqual(["D#", "Eb Minor"]);
    expect(scaleNames("blues", 10)).toEqual(["Bb Blues"]);
    expect(scaleNames("minor", 1)).toEqual(["C# Minor"]);
  });
});
