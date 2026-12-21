import { splitSuffix } from "@/utils/chords/chordTheory";
import {
  NoteFamily,
  joinNames,
  pitchClassOf,
  rootSpellings,
  spellBass,
} from "@/utils/music/noteNames";

/**
 * Chord names as the app shows them. The data names chords by sharp root and a long suffix
 * ("A#" + "maj7_d"); this turns that into what a player reads: "BbM7/D".
 */

/** Minor-family chords (m, m7, mM7, dim, m7b5...) take minor-key spellings: C#m, G#m, not Dbm, Abm. */
export function chordFamily(suffix: string): NoteFamily {
  const { base } = splitSuffix(suffix);
  if (base === "minor" || base.startsWith("dim")) return "minor";
  return base.startsWith("m") && !base.startsWith("maj") ? "minor" : "major";
}

/**
 * How a chord type is written: major seventh as M7 (CM7, CmM7, CaugM7), minor as m, a plain
 * major triad with no suffix.
 */
export function displaySuffix(suffix: string): string {
  const { base } = splitSuffix(suffix);
  if (base === "major") return "";
  if (base === "minor") return "m";
  if (base === "majb5") return "(b5)"; // a major triad with a flat fifth: C E Gb
  if (base === "maj#11") return "M7#11"; // the data's voicings all carry the major seventh
  return base.replace(/maj/g, "M");
}

/**
 * Every way the chord is written, preferred first: one name ("Ab7", "C#m7", "D/F#"), or two on the
 * enharmonic boundary ("F#7", "Gb7"). A slash bass is spelled against each root (F#/A#, Gb/Bb).
 */
export function chordNames(root: string, suffix: string): string[] {
  const { bass } = splitSuffix(suffix);
  const rootPc = pitchClassOf(root);
  const written = displaySuffix(suffix);
  const bassPc = bass == null ? -1 : pitchClassOf(bass);
  return rootSpellings(rootPc, chordFamily(suffix)).map((name) =>
    bassPc < 0 ? `${name}${written}` : `${name}${written}/${spellBass(name, bassPc)}`
  );
}

/** The chord's name as one string: "CM7", "F#7 / Gb7". */
export function chordLabel(root: string, suffix: string): string {
  return joinNames(chordNames(root, suffix));
}

// ===== Search =====

/** Chord types roughly by how often players look them up; search lists these first. */
const COMMON_TYPES = [
  "major", "minor", "7", "maj7", "m7", "sus4", "sus2", "add9", "6", "m6", "9", "m9", "maj9",
  "7sus4", "dim", "dim7", "aug", "m7b5", "5", "11", "13", "mmaj7", "m11", "6add9",
];

export function chordTypeRank(suffix: string): number {
  const index = COMMON_TYPES.indexOf(splitSuffix(suffix).base);
  return index < 0 ? COMMON_TYPES.length : index;
}

export interface ChordQuery {
  /** Root pitch class, or null when the query doesn't start with a note ("m7", "sus4"). */
  rootPc: number | null;
  /** The chord type as the app writes it ("M7", "m7", "sus4"), "" for none. */
  suffix: string;
  /** What follows a "/" - a full or partly typed bass note - or null with no slash. */
  bass: string | null;
}

// Other ways people type chord types, mapped to how the app writes them (longest first).
const TYPE_ALIASES: [RegExp, string][] = [
  [/major/g, "M"],
  [/minor/g, "m"],
  [/maj/gi, "M"],
  [/min/gi, "m"],
  [/Δ/g, "M"],
  [/ø7?/g, "m7b5"],
  [/°7/g, "dim7"],
  [/°/g, "dim"],
  [/^\+/g, "aug"],
  [/^-/g, "m"],
];

function normalizeType(type: string): string {
  let result = type;
  for (const [pattern, replacement] of TYPE_ALIASES) result = result.replace(pattern, replacement);
  if (result === "Mb5" || result === "b5") return "(b5)";
  return result.replace(/^M#11/, "M7#11");
}

// Queries that start with a chord type, not a root: "add9" isn't A + "dd9".
const TYPE_FIRST = /^(add|aug|dim)/i;

/**
 * Reads a search query: "Bbmaj7" -> root 10, "M7"; "gb" -> root 6; "c#m7/b" -> root 1, "m7",
 * bass "B"; "sus4" -> no root, "sus4". Sharps and flats may be typed as ♯/♭.
 */
export function parseChordQuery(query: string): ChordQuery {
  const text = query.replace(/♯/g, "#").replace(/♭/g, "b").replace(/\s+/g, "");
  const slash = text.indexOf("/");
  const head = slash < 0 ? text : text.slice(0, slash);
  const bass = slash < 0 ? null : text.slice(slash + 1);

  const rootMatch = TYPE_FIRST.test(head) ? null : /^([A-Ga-g])([#b]?)/.exec(head);
  if (!rootMatch) return { rootPc: null, suffix: normalizeType(head), bass };
  return {
    rootPc: pitchClassOf(rootMatch[1] + rootMatch[2]),
    suffix: normalizeType(head.slice(rootMatch[0].length)),
    bass,
  };
}

/**
 * How well a chord matches a parsed query - lower is better, null for no match. Chord types match
 * case-sensitively first, so "CM7" finds the major seventh before "Cm7".
 */
export function chordQueryScore(
  query: ChordQuery,
  rootPc: number,
  suffix: string,
  bassPc: number | null
): number | null {
  if (query.rootPc != null && query.rootPc !== rootPc) return null;
  const written = displaySuffix(suffix);

  let typeScore: number;
  if (written === query.suffix) typeScore = 0;
  // "maj"/"major" (and "M", on its way to "M7") also mean the plain major triad.
  else if (written === "" && query.suffix === "M") typeScore = 1;
  else if (written.toLowerCase() === query.suffix.toLowerCase()) typeScore = 1;
  else if (written.startsWith(query.suffix)) typeScore = 2;
  else if (written.toLowerCase().startsWith(query.suffix.toLowerCase())) typeScore = 3;
  else if (query.rootPc == null && written.toLowerCase().includes(query.suffix.toLowerCase())) typeScore = 4;
  else return null;

  if (query.bass == null) return typeScore + (bassPc == null ? 0 : 5);
  if (bassPc == null) return null;
  if (query.bass === "") return typeScore + 5;
  const typedBass = /^([A-Ga-g])([#b]?)$/.exec(query.bass);
  if (!typedBass) return null;
  // A bare letter also finds that letter's sharp and flat ("G/F" lists G/F and G/F#).
  const exactPc = pitchClassOf(typedBass[1] + typedBass[2]);
  if (bassPc === exactPc) return typeScore;
  if (typedBass[2] === "" && (bassPc === (exactPc + 1) % 12 || bassPc === (exactPc + 11) % 12)) {
    return typeScore + 1;
  }
  return null;
}
