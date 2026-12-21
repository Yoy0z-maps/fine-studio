/**
 * How the app spells notes and chord roots.
 *
 * Black keys follow the circle of fifths: a key with up to five sharps or flats has one clear
 * spelling (sharps for G D A E B and for minor chords like F#m C#m G#m, flats for F Bb Eb Ab Db
 * major), and where both spellings sit on the boundary both are shown, e.g. "F# / Gb".
 *
 *   major family (major, 7, M7, sus, aug, ...): C  C#/Db  D  Eb  E  F  F#/Gb  G  Ab  A  Bb  B
 *   minor family (m, m7, dim, m7b5, ...):       C  C#     D  D#/Eb E  F  F#     G  G#  A  Bb  B
 *
 * B stays B (Cb is practically never used). D#m/Ebm both have six accidentals, the minor
 * counterpart of F#/Gb major. Spellings are listed preferred-first as the user's chart has them.
 */

export type NoteFamily = "major" | "minor";

const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
export const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] as const;

const MAJOR_ROOTS: readonly (readonly string[])[] = [
  ["C"], ["C#", "Db"], ["D"], ["Eb"], ["E"], ["F"], ["F#", "Gb"], ["G"], ["Ab"], ["A"], ["Bb"], ["B"],
];
const MINOR_ROOTS: readonly (readonly string[])[] = [
  ["C"], ["C#"], ["D"], ["D#", "Eb"], ["E"], ["F"], ["F#"], ["G"], ["G#"], ["A"], ["Bb"], ["B"],
];

export const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** Pitch class (0 = C) of a note name such as "C", "c#", "Db", "B#" or "Ebb"; -1 if it isn't one. */
export function pitchClassOf(name: string): number {
  const match = /^([A-Ga-g])(#{1,2}|b{1,2})?$/.exec(name.trim());
  if (!match) return -1;
  const accidental = match[2] ?? "";
  const shift = accidental.startsWith("#") ? accidental.length : -accidental.length;
  return mod12(LETTER_PC[match[1].toUpperCase()] + shift);
}

/** The one or two names a chord root of this family is written with, preferred first. */
export function rootSpellings(pc: number, family: NoteFamily): readonly string[] {
  return (family === "minor" ? MINOR_ROOTS : MAJOR_ROOTS)[mod12(pc)];
}

/** Names for a single pitch (the tuner's note): the major-family spellings, e.g. ["Eb"], ["F#", "Gb"]. */
export function noteSpellings(pc: number): readonly string[] {
  return MAJOR_ROOTS[mod12(pc)];
}

const isAwkward = (name: string) =>
  /##|bb/.test(name) || name === "E#" || name === "B#" || name === "Fb" || name === "Cb";

/**
 * The note `semitones` above `root`, written as the given scale degree (3 for a third, 9 for a
 * ninth...), so A + major third is C#, Bb + major third is D, and C + #5 is G#. A spelling that
 * would need a double accidental or E#/B#/Fb/Cb falls back to the plain name in the root's
 * direction (C# + major third reads F, not E#), which is how guitar charts write them.
 */
export function spellInterval(root: string, semitones: number, degree: number): string {
  const rootPc = pitchClassOf(root);
  const target = mod12(rootPc + semitones);
  const letterIndex = LETTERS.indexOf(root[0].toUpperCase() as (typeof LETTERS)[number]);
  const letter = LETTERS[(letterIndex + ((degree - 1) % 7) + 7) % 7];
  const diff = mod12(target - LETTER_PC[letter] + 6) - 6; // -6..5
  const name = letter + (diff > 0 ? "#".repeat(diff) : "b".repeat(-diff));
  if (!isAwkward(name)) return name;
  // Flat roots (and F, the one flat key among the naturals) read best with flats.
  return root.includes("b") || root === "F" ? FLAT_NAMES[target] : SHARP_NAMES[target];
}

/** Scale degree a bass note's interval above the root is read as: b2 2 b3 3 4 #4 5 b6 6 b7 7. */
const BASS_DEGREE = [1, 2, 2, 3, 3, 4, 4, 5, 6, 6, 7, 7];

/** A slash chord's bass note written against its root: D + F# bass is "F#", Gb + A# bass is "Bb". */
export function spellBass(root: string, bassPc: number): string {
  const interval = mod12(bassPc - pitchClassOf(root));
  return spellInterval(root, interval, BASS_DEGREE[interval]);
}

/** Joins the spellings of one thing ("F#7", "Gb7") the way the app shows them: "F#7 / Gb7". */
export const DUAL_NAME_SEPARATOR = " / ";
export function joinNames(names: readonly string[]): string {
  return names.join(DUAL_NAME_SEPARATOR);
}
