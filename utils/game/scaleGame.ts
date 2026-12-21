import { getPattern, getPatternKeys } from "@/assets/data/scales/SCALE_FILES_MAP";
import { GameLevel, GameOption, ScaleNote, ScaleQuestion, ScaleType } from "@/types/game";
import { ScalePattern } from "@/types/scale";
import { pickSpread } from "@/utils/game/deck";
import { joinNames, mod12, NoteFamily, rootSpellings } from "@/utils/music/noteNames";
import { shuffled } from "@/utils/shuffle";

interface ScaleTypeInfo {
  /** The pattern file, in the key it's written in. */
  dataId: string;
  dataRootPc: number;
  intervals: number[];
  family: NoteFamily;
  typeName: string;
}

export const SCALE_TYPES: Record<ScaleType, ScaleTypeInfo> = {
  major: { dataId: "c_major", dataRootPc: 0, intervals: [0, 2, 4, 5, 7, 9, 11], family: "major", typeName: "Major" },
  pentatonic: { dataId: "c_pentatonic", dataRootPc: 0, intervals: [0, 2, 4, 7, 9], family: "major", typeName: "Pentatonic" },
  minor: { dataId: "a_minor", dataRootPc: 9, intervals: [0, 2, 3, 5, 7, 8, 10], family: "minor", typeName: "Minor" },
  blues: { dataId: "a_blues", dataRootPc: 9, intervals: [0, 3, 5, 6, 7, 10], family: "minor", typeName: "Blues" },
};

const SCALE_TYPE_IDS = Object.keys(SCALE_TYPES) as ScaleType[];

/** "G Major", "Bb Minor", ["F# Major", "Gb Major"] - roots spelled like chords of the same family. */
/**
 * A scale's name as display parts: ["G Major"], or on the enharmonic boundary the two roots with
 * the type written once, ["F#", "Gb Major"], which joins to "F# / Gb Major".
 */
export function scaleNames(scaleType: ScaleType, rootPc: number): string[] {
  const info = SCALE_TYPES[scaleType];
  const roots = rootSpellings(rootPc, info.family);
  return roots.map((root, i) => (i === roots.length - 1 ? `${root} ${info.typeName}` : root));
}

interface ScaleLevelConfig {
  roots: Record<ScaleType, number[]>;
  /** Only patterns that stay at or below this fret (the low positions). */
  maxFret?: number;
  hints: boolean;
}

const sameRoots = (major: number[], minor: number[]): Record<ScaleType, number[]> => ({
  major,
  pentatonic: major,
  minor,
  blues: minor,
});
const ALL_KEYS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export const SCALE_LEVELS: Record<GameLevel, ScaleLevelConfig> = {
  // The four scales as written (C major/pentatonic, A minor/blues), low positions.
  1: { roots: sameRoots([0], [9]), maxFret: 8, hints: true },
  2: { roots: sameRoots([0], [9]), hints: true },
  // Moved to the keys with up to two sharps or flats: C G D F Bb / A E B D G.
  3: { roots: sameRoots([0, 7, 2, 5, 10], [9, 4, 11, 2, 7]), hints: true },
  4: { roots: sameRoots(ALL_KEYS, ALL_KEYS), hints: true },
  5: { roots: sameRoots(ALL_KEYS, ALL_KEYS), hints: false },
};

/** Patterns are moved along the neck but kept within this fret. */
export const MAX_SCALE_FRET = 17;

const OPEN_STRING_MIDI: Record<number, number> = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 };

export const scaleNotePitchClass = (string: number, fret: number) => mod12(OPEN_STRING_MIDI[string] + fret);

function patternNotes(pattern: ScalePattern): ScaleNote[] {
  return pattern.positions.flatMap((position) =>
    position.frets.map((fret) => ({
      string: position.string,
      fret,
      root: position.root_frets?.includes(fret) ?? false,
      blue: position.blue_notes?.includes(fret) ?? false,
    }))
  );
}

/**
 * A pattern moved to another key. A box shape plays the same anywhere on the neck, so it shifts
 * by the interval between the keys - by the smallest shift (up or down an octave) that keeps every
 * note between the open string and MAX_SCALE_FRET.
 */
export function transposePattern(notes: readonly ScaleNote[], semitones: number): ScaleNote[] | null {
  const frets = notes.map((note) => note.fret);
  const low = Math.min(...frets);
  const high = Math.max(...frets);
  const base = mod12(semitones);
  const shifts = [base, base - 12, base + 12]
    .filter((shift) => low + shift >= 0 && high + shift <= MAX_SCALE_FRET)
    .sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
  if (shifts.length === 0) return null;
  return notes.map((note) => ({ ...note, fret: note.fret + shifts[0] }));
}

export interface ScaleCandidate {
  id: string;
  scaleType: ScaleType;
  rootPc: number;
  patternNumber: number;
  notes: ScaleNote[];
}

interface ScaleIdentity {
  key: string;
  scaleType: ScaleType;
  rootPc: number;
  names: string[];
  label: string;
  pitchKey: string;
}

export interface ScalePool {
  candidates: ScaleCandidate[];
  /** Every scale (type + key) of the level, for answer options. */
  scales: ScaleIdentity[];
  hints: boolean;
}

const scaleKey = (scaleType: ScaleType, rootPc: number) => `${scaleType}:${rootPc}`;

function scaleIdentity(scaleType: ScaleType, rootPc: number): ScaleIdentity {
  const names = scaleNames(scaleType, rootPc);
  return {
    key: scaleKey(scaleType, rootPc),
    scaleType,
    rootPc,
    names,
    label: joinNames(names),
    pitchKey: scalePitchClasses(scaleType, rootPc).sort((a, b) => a - b).join(","),
  };
}

export function scalePitchClasses(scaleType: ScaleType, rootPc: number): number[] {
  return SCALE_TYPES[scaleType].intervals.map((interval) => mod12(rootPc + interval));
}

const pools = new Map<GameLevel, ScalePool>();

export function getScalePool(level: GameLevel): ScalePool {
  const cached = pools.get(level);
  if (cached) return cached;

  const config = SCALE_LEVELS[level];
  const candidates: ScaleCandidate[] = [];
  const scales: ScaleIdentity[] = [];

  for (const scaleType of SCALE_TYPE_IDS) {
    const info = SCALE_TYPES[scaleType];
    for (const rootPc of config.roots[scaleType]) {
      scales.push(scaleIdentity(scaleType, rootPc));
      for (const patternKey of getPatternKeys(info.dataId)) {
        const pattern = getPattern(info.dataId, patternKey);
        if (!pattern) continue;
        const notes = transposePattern(patternNotes(pattern), rootPc - info.dataRootPc);
        if (!notes) continue;
        if (config.maxFret != null && notes.some((note) => note.fret > config.maxFret!)) continue;
        candidates.push({
          id: `${scaleKey(scaleType, rootPc)}:${patternKey}`,
          scaleType,
          rootPc,
          patternNumber: Number(patternKey.replace(/\D/g, "")) || 1,
          notes,
        });
      }
    }
  }

  const pool = { candidates, scales, hints: config.hints };
  pools.set(level, pool);
  return pool;
}

const toScaleOption = (scale: ScaleIdentity): GameOption => ({
  id: scale.key,
  names: scale.names,
  label: scale.label,
});

/**
 * Three wrong answers: another scale on the same root, the same scale in a neighboring key, and
 * (when roots are colored) the relative scale with the same notes. Without colored roots a scale
 * with the same notes would be indistinguishable, so it's left out.
 */
export function scaleOptions(
  answer: ScaleIdentity,
  pool: ScalePool,
  random: () => number = Math.random
): GameOption[] {
  const valid = pool.scales.filter(
    (scale) =>
      scale.key !== answer.key &&
      scale.label !== answer.label &&
      (pool.hints || scale.pitchKey !== answer.pitchKey)
  );
  const neighbor = (scale: ScaleIdentity) =>
    [2, 5, 7, 10].includes(mod12(scale.rootPc - answer.rootPc));
  const distractors = pickSpread(
    [
      valid.filter((scale) => scale.rootPc === answer.rootPc),
      valid.filter((scale) => scale.scaleType === answer.scaleType && neighbor(scale)),
      valid.filter((scale) => scale.pitchKey === answer.pitchKey),
    ],
    valid,
    3,
    (scale) => scale.label,
    random
  );
  return shuffled([answer, ...distractors], random).map(toScaleOption);
}

export function makeScaleQuestion(
  candidate: ScaleCandidate,
  pool: ScalePool,
  random: () => number = Math.random
): ScaleQuestion {
  const identity = scaleIdentity(candidate.scaleType, candidate.rootPc);
  return {
    kind: "scale",
    id: candidate.id,
    scaleType: candidate.scaleType,
    rootPc: candidate.rootPc,
    names: identity.names,
    label: identity.label,
    patternNumber: candidate.patternNumber,
    notes: candidate.notes,
    pitchClasses: scalePitchClasses(candidate.scaleType, candidate.rootPc),
    showHints: pool.hints,
    autoWindow: pool.hints,
    options: scaleOptions(identity, pool, random),
  };
}

export const noteKey = (string: number, fret: number) => `${string}-${fret}`;

export interface ScaleGrade {
  correct: boolean;
  /** Pattern notes tapped. */
  hit: string[];
  /** Pattern notes not tapped. */
  missed: string[];
  /** Taps on notes outside the scale. */
  wrong: string[];
  /** Taps on scale notes outside the pattern - not wrong, just extra. */
  extra: string[];
}

/** Right when every note of the pattern is tapped and nothing outside the scale is. */
export function gradeScale(question: ScaleQuestion, tapped: ReadonlySet<string>): ScaleGrade {
  const pattern = new Set(question.notes.map((note) => noteKey(note.string, note.fret)));
  const inScale = new Set(question.pitchClasses);
  const hit: string[] = [];
  const wrong: string[] = [];
  const extra: string[] = [];
  for (const key of tapped) {
    const [string, fret] = key.split("-").map(Number);
    if (pattern.has(key)) hit.push(key);
    else if (inScale.has(scaleNotePitchClass(string, fret))) extra.push(key);
    else wrong.push(key);
  }
  const missed = [...pattern].filter((key) => !tapped.has(key));
  return { correct: missed.length === 0 && wrong.length === 0, hit, missed, wrong, extra };
}
