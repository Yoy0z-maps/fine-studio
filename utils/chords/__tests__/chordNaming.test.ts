import { chordLabel, chordNames, displaySuffix } from "@/utils/chords/chordNaming";
import { searchChords } from "@/utils/chords/chordData";
import { analyzeFretting, chordToneNames } from "@/utils/chords/chordTheory";
import { noteSpellings, spellBass } from "@/utils/music/noteNames";

describe("chord names", () => {
  it("writes major sevenths as M7 and minor chords with m", () => {
    expect(chordLabel("C", "major")).toBe("C");
    expect(chordLabel("C", "minor")).toBe("Cm");
    expect(chordLabel("C", "maj7")).toBe("CM7");
    expect(chordLabel("C", "m7")).toBe("Cm7");
    expect(chordLabel("C", "mmaj7")).toBe("CmM7");
    expect(chordLabel("C", "maj9")).toBe("CM9");
    expect(chordLabel("C", "augmaj7")).toBe("CaugM7");
    expect(displaySuffix("maj#11")).toBe("M7#11");
    expect(displaySuffix("majb5")).toBe("(b5)");
  });

  it("uses flats for flat-key major chords and sharps for sharp-side minor chords", () => {
    expect(chordLabel("A#", "major")).toBe("Bb");
    expect(chordLabel("D#", "7")).toBe("Eb7");
    expect(chordLabel("G#", "maj7")).toBe("AbM7");
    expect(chordLabel("A#", "minor")).toBe("Bbm");
    expect(chordLabel("C#", "minor")).toBe("C#m");
    expect(chordLabel("F#", "m7")).toBe("F#m7");
    expect(chordLabel("G#", "minor")).toBe("G#m");
    expect(chordLabel("G#", "dim")).toBe("G#dim");
    expect(chordLabel("B", "7")).toBe("B7");
  });

  it("shows both names on the enharmonic boundary", () => {
    expect(chordNames("F#", "major")).toEqual(["F#", "Gb"]);
    expect(chordLabel("C#", "7")).toBe("C#7 / Db7");
    expect(chordLabel("F#", "maj7")).toBe("F#M7 / GbM7");
    expect(chordLabel("D#", "minor")).toBe("D#m / Ebm");
  });

  it("spells slash basses against the root", () => {
    expect(chordLabel("D", "_f#")).toBe("D/F#");
    expect(chordLabel("A#", "_d")).toBe("Bb/D");
    expect(chordLabel("F#", "_a#")).toBe("F#/A# / Gb/Bb");
    expect(chordLabel("A", "m_g#")).toBe("Am/G#");
    expect(chordLabel("C", "maj7_e")).toBe("CM7/E");
    expect(spellBass("C#", 5)).toBe("F"); // not E#
    expect(spellBass("Eb", 11)).toBe("B"); // not Cb
  });

  it("names single notes for the tuner", () => {
    expect(noteSpellings(1)).toEqual(["C#", "Db"]);
    expect(noteSpellings(3)).toEqual(["Eb"]);
    expect(noteSpellings(6)).toEqual(["F#", "Gb"]);
    expect(noteSpellings(10)).toEqual(["Bb"]);
    expect(noteSpellings(11)).toEqual(["B"]);
  });
});

describe("chord tones", () => {
  it("spells tones from the root", () => {
    expect(chordToneNames("C", "maj7")).toEqual(["C", "E", "G", "B"]);
    expect(chordToneNames("Ab", "7")).toEqual(["Ab", "C", "Eb", "Gb"]);
    expect(chordToneNames("F#", "major")).toEqual(["F#", "A#", "C#"]);
    expect(chordToneNames("C", "aug")).toEqual(["C", "E", "G#"]);
    expect(chordToneNames("B", "dim")).toEqual(["B", "D", "F"]);
  });
});

describe("analyzeFretting", () => {
  // Index 0 = 6th string (low E).
  it("accepts any correct voicing", () => {
    expect(analyzeFretting(0, "major", [-1, 3, 2, 0, 1, 0]).correct).toBe(true); // x32010
    expect(analyzeFretting(0, "major", [-1, 3, 2, 0, 1, -1]).correct).toBe(true); // x3201x
    expect(analyzeFretting(0, "major", [-1, 3, 5, 5, 5, 3]).correct).toBe(true); // barre
    expect(analyzeFretting(0, "7", [-1, 3, 2, 3, 1, -1]).correct).toBe(true); // fifth left out
  });

  it("rejects wrong notes, missing tones and inversions", () => {
    const wrong = analyzeFretting(0, "major", [-1, 3, 2, 0, 2, 0]); // D on the B string
    expect(wrong.correct).toBe(false);
    expect(wrong.wrongStrings).toEqual([4]);

    const missing = analyzeFretting(0, "major", [-1, 3, 2, -1, -1, -1]);
    expect(missing.correct).toBe(false);
    expect(missing.missing.map((tone) => tone.symbol)).toEqual(["5"]);

    const inversion = analyzeFretting(0, "major", [3, 3, 2, 0, 1, 0]); // C/G
    expect(inversion.correct).toBe(false);
    expect(inversion.bassNotRoot).toBe(true);

    expect(analyzeFretting(0, "major", [-1, -1, -1, -1, -1, -1]).correct).toBe(false);
  });
});

describe("searchChords", () => {
  const names = (query: string, limit = 5) => searchChords(query, limit).map((c) => c.displayName);

  it("lists the plain chord first", () => {
    expect(names("C")[0]).toBe("C");
    expect(names("Am")[0]).toBe("Am");
  });

  it("finds enharmonic and legacy spellings", () => {
    expect(names("Gb7")[0]).toBe("F#7 / Gb7");
    expect(names("F#7")[0]).toBe("F#7 / Gb7");
    expect(names("bb")[0]).toBe("Bb");
    expect(names("A#m")[0]).toBe("Bbm");
    expect(names("Cmaj7")[0]).toBe("CM7");
    expect(names("cmaj7")[0]).toBe("CM7");
    expect(names("CM7")[0]).toBe("CM7");
    expect(names("Cm7")[0]).toBe("Cm7");
    expect(names("D/F#")[0]).toBe("D/F#");
    expect(names("add9")[0]).toBe("Cadd9");
  });
});
