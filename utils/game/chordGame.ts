import { ChordQuestion, ChordVoicing, GameLevel, GameOption } from "@/types/game";
import { loadChord } from "@/utils/chords/chordData";
import { chordLabel, chordNames } from "@/utils/chords/chordNaming";
import { analyzeFretting, chordPitchClasses, FrettingAnalysis } from "@/utils/chords/chordTheory";
import { parseBarres, parseFingers, parseFrets } from "@/utils/chords/parseFrets";
import { pitchClassOf } from "@/utils/music/noteNames";
import { pickSpread } from "@/utils/game/deck";
import { shuffled } from "@/utils/shuffle";

interface ChordLevelConfig {
  types: string[];
  roots: string[];
  /** A chord comes up only if its standard (first) shape stays at or below this fret. */
  maxFret: number;
  /** Identify mode shows any shape up to maxFret instead of always the standard one. */
  anyVoicing: boolean;
  /** Exact chords for the level ("root:suffix"), overriding types x roots. */
  only?: string[];
}

const NATURAL_ROOTS = ["C", "D", "E", "F", "G", "A", "B"];
const ALL_ROOTS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export const CHORD_LEVELS: Record<GameLevel, ChordLevelConfig> = {
  // The eight first open chords.
  1: {
    types: [],
    roots: [],
    maxFret: 3,
    anyVoicing: false,
    only: ["C:major", "D:major", "E:major", "G:major", "A:major", "A:minor", "D:minor", "E:minor"],
  },
  // Sevenths and the first barre shapes (F, Bm).
  2: { types: ["major", "minor", "7", "m7"], roots: NATURAL_ROOTS, maxFret: 4, anyVoicing: false },
  3: {
    types: ["major", "minor", "7", "maj7", "m7", "sus2", "sus4"],
    roots: NATURAL_ROOTS,
    maxFret: 5,
    anyVoicing: false,
  },
  4: {
    types: ["major", "minor", "7", "maj7", "m7", "sus4", "add9", "dim", "aug"],
    roots: ALL_ROOTS,
    maxFret: 7,
    anyVoicing: true,
  },
  5: {
    types: [
      "major", "minor", "7", "maj7", "m7", "6", "m6", "9", "m9", "maj9", "7sus4", "sus2", "sus4",
      "add9", "dim", "dim7", "aug", "m7b5",
    ],
    roots: ALL_ROOTS,
    maxFret: 12,
    anyVoicing: true,
  },
};

export interface ChordCandidate {
  id: string;
  root: string;
  suffix: string;
  rootPc: number;
  names: string[];
  label: string;
  /** Sorted pitch classes: two chords with the same set (Caug/Eaug, Csus2/Gsus4) can't both be options. */
  pitchKey: string;
  voicings: ChordVoicing[];
  /** Shapes identify mode may show. */
  shownVoicings: ChordVoicing[];
}

const maxPlayedFret = (voicing: ChordVoicing) => Math.max(0, ...voicing.frets);

function toVoicing(raw: { frets: string; fingers: string; barres?: string }): ChordVoicing {
  return { frets: parseFrets(raw.frets), fingers: parseFingers(raw.fingers), barres: parseBarres(raw.barres) };
}

const pools = new Map<GameLevel, ChordCandidate[]>();

/** The chords a level asks about. Built once per level from static data. */
export function getChordPool(level: GameLevel): ChordCandidate[] {
  const cached = pools.get(level);
  if (cached) return cached;

  const config = CHORD_LEVELS[level];
  const pairs =
    config.only?.map((entry) => entry.split(":") as [string, string]) ??
    config.roots.flatMap((root) => config.types.map((suffix) => [root, suffix] as [string, string]));

  const pool: ChordCandidate[] = [];
  for (const [root, suffix] of pairs) {
    const data = loadChord(root, suffix);
    if (!data?.positions?.length) continue;
    const voicings = data.positions.map(toVoicing);
    if (maxPlayedFret(voicings[0]) > config.maxFret) continue;

    const rootPc = pitchClassOf(root);
    pool.push({
      id: `${root}_${suffix}`,
      root,
      suffix,
      rootPc,
      names: chordNames(root, suffix),
      label: chordLabel(root, suffix),
      pitchKey: [...chordPitchClasses(rootPc, suffix)].sort((a, b) => a - b).join(","),
      voicings,
      shownVoicings: config.anyVoicing
        ? voicings.filter((voicing) => maxPlayedFret(voicing) <= config.maxFret)
        : [voicings[0]],
    });
  }

  pools.set(level, pool);
  return pool;
}

export const toChordOption = (candidate: ChordCandidate): GameOption => ({
  id: candidate.id,
  names: candidate.names,
  label: candidate.label,
});

/**
 * Three wrong answers that teach something: one on the same root (C vs Cm), one of the same type
 * (C vs G), the rest at random - never a chord with the very same notes, which would also be right.
 */
export function chordOptions(
  answer: ChordCandidate,
  pool: readonly ChordCandidate[],
  random: () => number = Math.random
): GameOption[] {
  const valid = pool.filter(
    (candidate) =>
      candidate.id !== answer.id && candidate.pitchKey !== answer.pitchKey && candidate.label !== answer.label
  );
  const distractors = pickSpread(
    [
      valid.filter((candidate) => candidate.rootPc === answer.rootPc),
      valid.filter((candidate) => candidate.suffix === answer.suffix),
    ],
    valid,
    3,
    (candidate) => candidate.label,
    random
  );
  return shuffled([answer, ...distractors], random).map(toChordOption);
}

export function makeChordQuestion(
  candidate: ChordCandidate,
  pool: readonly ChordCandidate[],
  random: () => number = Math.random
): ChordQuestion {
  const shown = candidate.shownVoicings;
  return {
    kind: "chord",
    id: candidate.id,
    root: candidate.root,
    suffix: candidate.suffix,
    rootPc: candidate.rootPc,
    names: candidate.names,
    label: candidate.label,
    voicing: shown[Math.floor(random() * shown.length)] ?? candidate.voicings[0],
    voicings: candidate.voicings,
    options: chordOptions(candidate, pool, random),
  };
}

export interface ChordGrade extends FrettingAnalysis {
  /** The data shape closest to where the player fretted, to show as the answer. */
  reference: ChordVoicing;
}

/** Grades a fretting by the notes it plays, so any correct voicing counts. */
export function gradeChord(question: ChordQuestion, frets: readonly number[]): ChordGrade {
  const analysis = analyzeFretting(question.rootPc, question.suffix, frets);
  const exact = question.voicings.find((voicing) => voicing.frets.every((fret, i) => fret === frets[i]));
  return {
    ...analysis,
    correct: analysis.correct || exact != null,
    reference: exact ?? nearestVoicing(question, frets),
  };
}

function nearestVoicing(question: ChordQuestion, frets: readonly number[]): ChordVoicing {
  const pressed = frets.filter((fret) => fret > 0);
  if (pressed.length === 0) return question.voicing;
  const center = (pressed.reduce((sum, fret) => sum + fret, 0) / pressed.length);
  let best = question.voicing;
  let bestDistance = Infinity;
  for (const voicing of question.voicings) {
    const notes = voicing.frets.filter((fret) => fret > 0);
    if (notes.length === 0) continue;
    const distance = Math.abs(notes.reduce((sum, fret) => sum + fret, 0) / notes.length - center);
    if (distance < bestDistance) {
      best = voicing;
      bestDistance = distance;
    }
  }
  return best;
}
