import {
  CHORD_FILES_MAP,
  CHORDS_WITHOUT_VOICINGS,
} from "@/assets/data/chords/CHORD_FILES_MAP";
import { ChordFileData, ChordItem } from "@/types/chord";
import {
  chordLabel,
  chordQueryScore,
  chordTypeRank,
  parseChordQuery,
} from "@/utils/chords/chordNaming";
import { splitSuffix } from "@/utils/chords/chordTheory";
import { pitchClassOf } from "@/utils/music/noteNames";

/** Loads one chord's file. Each file is evaluated the first time it's requested, then cached. */
export function loadChord(root: string, suffix: string): ChordFileData | undefined {
  return CHORD_FILES_MAP[root]?.[suffix]?.();
}

/**
 * The name a chord is shown with ("CM7", "F#7 / Gb7", "D/F#"), from its map key so listing and
 * searching don't have to load the files.
 */
export function chordDisplayName(root: string, suffix: string): string {
  return chordLabel(root, suffix);
}

export function hasVoicings(root: string, suffix: string): boolean {
  return CHORD_FILES_MAP[root]?.[suffix] != null && !CHORDS_WITHOUT_VOICINGS.has(`${root}/${suffix}`);
}

type SearchEntry = {
  root: string;
  suffix: string;
  rootPc: number;
  bassPc: number | null;
  typeRank: number;
};

let searchIndex: SearchEntry[] | null = null;

/** Every chord that has voicings, in map order. */
function getSearchIndex(): readonly SearchEntry[] {
  if (!searchIndex) {
    searchIndex = [];
    for (const root of Object.keys(CHORD_FILES_MAP)) {
      for (const suffix of Object.keys(CHORD_FILES_MAP[root])) {
        if (CHORDS_WITHOUT_VOICINGS.has(`${root}/${suffix}`)) continue;
        const { bass } = splitSuffix(suffix);
        searchIndex.push({
          root,
          suffix,
          rootPc: pitchClassOf(root),
          bassPc: bass == null ? null : pitchClassOf(bass),
          typeRank: chordTypeRank(suffix),
        });
      }
    }
  }
  return searchIndex;
}

/**
 * Chords matching a search, best first: "C" lists C before C7 and slash chords; "Gb7" and "F#7"
 * both find F#7 / Gb7; "CM7" finds the major seventh before Cm7; "maj7" and "min7" still work.
 */
export function searchChords(query: string, limit = 20): ChordItem[] {
  if (!query.trim()) return [];
  const parsed = parseChordQuery(query);
  const scored: { entry: SearchEntry; score: number }[] = [];
  for (const entry of getSearchIndex()) {
    const score = chordQueryScore(parsed, entry.rootPc, entry.suffix, entry.bassPc);
    if (score != null) scored.push({ entry, score });
  }
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      a.entry.typeRank - b.entry.typeRank ||
      a.entry.rootPc - b.entry.rootPc ||
      (a.entry.bassPc ?? -1) - (b.entry.bassPc ?? -1)
  );
  return scored.slice(0, limit).map(({ entry }) => ({
    root: entry.root,
    suffix: entry.suffix,
    displayName: chordLabel(entry.root, entry.suffix),
  }));
}
