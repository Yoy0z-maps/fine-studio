import { mod12, spellInterval } from "@/utils/music/noteNames";

/**
 * Chord formulas for every chord type in assets/data/chords, keyed by the data's suffix. Tones in
 * parentheses may be left out of a voicing (the fifth of a seventh chord, the ninth and eleventh
 * of a thirteenth...). Every one of the ~99,000 voicings in the data was checked against these.
 */
const FORMULAS: Record<string, string> = {
  major: "1 3 5",
  minor: "1 b3 5",
  "5": "1 5",
  "6": "1 3 (5) 6",
  "6add9": "1 3 (5) 6 9",
  "6b5": "1 3 b5 6",
  "7": "1 3 (5) b7",
  "7#9": "1 3 (5) b7 #9",
  "7#9b5": "1 3 b5 b7 #9",
  "7b5": "1 3 b5 b7",
  "7b9": "1 3 (5) b7 b9",
  "7sus2": "1 2 (5) b7",
  "7sus2#5": "1 2 #5 b7",
  "7sus2sus4": "1 2 4 (5) b7",
  "7sus4": "1 4 (5) b7",
  "7sus4#5": "1 4 #5 b7",
  "9": "1 3 (5) b7 9",
  "9b5": "1 3 b5 b7 9",
  "9sus4": "1 4 (5) b7 9",
  "11": "1 (3) (5) b7 (9) 11",
  "13": "1 3 (5) b7 (9) (11) 13",
  add9: "1 3 (5) 9",
  aug: "1 3 #5",
  aug7: "1 3 #5 b7",
  aug9: "1 3 #5 b7 9",
  augmaj7: "1 3 #5 7",
  augmaj9: "1 3 #5 7 9",
  dim: "1 b3 b5",
  dim7: "1 b3 b5 bb7",
  "m#5": "1 b3 #5",
  m11: "1 b3 (5) b7 (9) 11",
  m13: "1 b3 (5) b7 (9) (11) 13",
  m6: "1 b3 (5) 6",
  m6add9: "1 b3 (5) 6 9",
  "m7#5": "1 b3 #5 b7",
  m7: "1 b3 (5) b7",
  m7b5: "1 b3 b5 b7",
  m9: "1 b3 (5) b7 9",
  "maj#11": "1 3 (5) 7 (9) #11",
  maj11: "1 (3) (5) 7 (9) 11",
  maj13: "1 3 (5) 7 (9) (11) 13",
  maj7: "1 3 (5) 7",
  maj7b5: "1 3 b5 7",
  maj7sus2: "1 2 (5) 7",
  maj7sus2sus4: "1 2 4 (5) 7",
  "maj7sus4#5": "1 4 #5 7",
  maj7sus4: "1 4 (5) 7",
  maj9: "1 3 (5) 7 9",
  majb5: "1 3 b5",
  mbb5: "1 b3 bb5",
  mmaj11: "1 b3 (5) 7 (9) 11",
  mmaj13: "1 b3 (5) 7 (9) (11) 13",
  "mmaj7#5": "1 b3 #5 7",
  mmaj7: "1 b3 (5) 7",
  mmaj7b5: "1 b3 b5 7",
  mmaj7bb5: "1 b3 bb5 7",
  mmaj9: "1 b3 (5) 7 9",
  "sus2#5": "1 2 #5",
  sus2: "1 2 5",
  sus2b5: "1 2 b5",
  sus2sus4: "1 2 4 5",
  "sus4#5": "1 4 #5",
  sus4: "1 4 5",
};

const DEGREE_SEMITONES: Record<number, number> = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 9: 14, 11: 17, 13: 21 };

export interface ChordTone {
  /** Semitones above the root, 0-11. */
  interval: number;
  /** Scale degree as written in the formula (1, 3, 5, 7, 9, 11, 13). */
  degree: number;
  /** The formula's own token, e.g. "b3", "#5", "9". */
  symbol: string;
  optional: boolean;
}

const formulaCache = new Map<string, ChordTone[]>();

function parseFormula(formula: string): ChordTone[] {
  return formula.split(" ").map((token) => {
    const optional = token.startsWith("(");
    const symbol = token.replace(/[()]/g, "");
    const match = /^(b{0,2}|#?)(\d+)$/.exec(symbol);
    if (!match) throw new Error(`Bad chord formula token: ${token}`);
    const degree = Number(match[2]);
    const shift = match[1].startsWith("#") ? match[1].length : -match[1].length;
    return { interval: mod12(DEGREE_SEMITONES[degree] + shift), degree, symbol, optional };
  });
}

/**
 * A chord type's suffix without its slash bass ("maj7_e" -> "maj7", "_e" -> "major",
 * "m_e" -> "minor"), and the bass note's lowercase sharp name if it has one.
 */
export function splitSuffix(suffix: string): { base: string; bass: string | null } {
  const slash = suffix.lastIndexOf("_");
  if (slash < 0) return { base: suffix, bass: null };
  const base = suffix.slice(0, slash);
  return {
    base: base === "" ? "major" : base === "m" ? "minor" : base,
    bass: suffix.slice(slash + 1),
  };
}

/** The tones of a chord type (by data suffix, slash bass ignored), or null for an unknown type. */
export function chordFormula(suffix: string): readonly ChordTone[] | null {
  const { base } = splitSuffix(suffix);
  const cached = formulaCache.get(base);
  if (cached) return cached;
  const formula = FORMULAS[base];
  if (!formula) return null;
  const tones = parseFormula(formula);
  formulaCache.set(base, tones);
  return tones;
}

export const KNOWN_CHORD_TYPES: readonly string[] = Object.keys(FORMULAS);

/** Every pitch class a chord may contain (optional tones included). */
export function chordPitchClasses(rootPc: number, suffix: string): Set<number> {
  return new Set((chordFormula(suffix) ?? []).map((tone) => mod12(rootPc + tone.interval)));
}

/** A chord's tones spelled from its root, e.g. ("Ab", "7") -> Ab C Eb Gb; optional tones included. */
export function chordToneNames(root: string, suffix: string): string[] {
  return (chordFormula(suffix) ?? []).map((tone) => spellInterval(root, tone.interval, tone.degree));
}

/** Open strings in MIDI, index 0 = 6th string (low E) ... 5 = 1st string (high E). */
export const GUITAR_OPEN_MIDI = [40, 45, 50, 55, 59, 64];

export interface FrettingAnalysis {
  correct: boolean;
  /** How many strings sound. */
  sounding: number;
  /** Indexes (0 = low E) of strings whose note isn't in the chord. */
  wrongStrings: number[];
  /** Required chord tones nobody plays. */
  missing: ChordTone[];
  /** Pitch classes played that aren't in the chord. */
  extraPitchClasses: number[];
  /** The lowest note isn't the root (an inversion: a different chord name). */
  bassNotRoot: boolean;
}

/**
 * Whether a fretting (index 0 = low E, -1 muted, 0 open) plays the chord: every note is a chord
 * tone, every required tone is there, and the root is the lowest note - so any correct voicing
 * anywhere on the neck counts, not only the ones in the data.
 */
export function analyzeFretting(rootPc: number, suffix: string, frets: readonly number[]): FrettingAnalysis {
  const tones = chordFormula(suffix) ?? [];
  const allowed = new Set(tones.map((tone) => tone.interval));
  const played: { string: number; midi: number; interval: number }[] = [];
  frets.forEach((fret, string) => {
    if (fret < 0) return;
    const midi = GUITAR_OPEN_MIDI[string] + fret;
    played.push({ string, midi, interval: mod12(midi - rootPc) });
  });

  const playedIntervals = new Set(played.map((note) => note.interval));
  const wrongStrings = played.filter((note) => !allowed.has(note.interval)).map((note) => note.string);
  const missing = tones.filter((tone) => !tone.optional && !playedIntervals.has(tone.interval));
  const extraPitchClasses = [
    ...new Set(played.filter((note) => !allowed.has(note.interval)).map((note) => mod12(note.midi))),
  ];
  const lowest = played.reduce<(typeof played)[number] | null>(
    (low, note) => (low == null || note.midi < low.midi ? note : low),
    null
  );
  const bassNotRoot = lowest != null && lowest.interval !== 0;

  return {
    correct: played.length > 0 && wrongStrings.length === 0 && missing.length === 0 && !bassNotRoot,
    sounding: played.length,
    wrongStrings,
    missing,
    extraPitchClasses,
    bassNotRoot,
  };
}
