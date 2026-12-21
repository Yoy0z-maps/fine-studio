/**
 * 코드/스케일 게임 타입
 */

export type GameKind = "chord" | "scale";
export type GameMode = "identify" | "play";
export type GameLevel = 1 | 2 | 3 | 4 | 5;

export const GAME_LEVELS: readonly GameLevel[] = [1, 2, 3, 4, 5];

/** Questions per round. */
export const ROUND_LENGTH = 10;

/** A chord shape, index 0 = 6th string (low E): -1 muted, 0 open. */
export interface ChordVoicing {
  frets: number[];
  fingers: number[];
  barres: number[];
}

/** A multiple-choice answer. `names` holds one name, or two on the enharmonic boundary. */
export interface GameOption {
  id: string;
  names: string[];
  label: string;
}

export interface ChordQuestion {
  kind: "chord";
  id: string;
  root: string;
  suffix: string;
  rootPc: number;
  names: string[];
  label: string;
  /** The shape shown in identify mode. */
  voicing: ChordVoicing;
  /** Every shape in the data, for revealing the one nearest to where the player was. */
  voicings: ChordVoicing[];
  options: GameOption[];
}

export type ScaleType = "major" | "minor" | "pentatonic" | "blues";

/** One note of a scale pattern; string 1 = high E ... 6 = low E, fret 0 = open. */
export interface ScaleNote {
  string: number;
  fret: number;
  root: boolean;
  blue: boolean;
}

export interface ScaleQuestion {
  kind: "scale";
  id: string;
  scaleType: ScaleType;
  rootPc: number;
  names: string[];
  label: string;
  patternNumber: number;
  notes: ScaleNote[];
  /** Pitch classes of the scale. */
  pitchClasses: number[];
  /** Roots and blue notes drawn in their own colors (off at the top level). */
  showHints: boolean;
  /** Play mode opens the fretboard on the pattern (off at the top level: find it yourself). */
  autoWindow: boolean;
  options: GameOption[];
}

export type GameQuestion = ChordQuestion | ScaleQuestion;

export type AnswerState = "pending" | "correct" | "wrong";

export interface RoundEntry {
  id: string;
  label: string;
  correct: boolean;
}

export interface GameRecord {
  bestScore: number;
  bestStreak: number;
  plays: number;
}
