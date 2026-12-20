// Chord theory + shape picking for the "Chord of the Day" posts (chord.html). Plain script: it defines
// globalThis.ChordKit, so node can load it too (node -e 'require("./chordkit.js")').
(function () {
  // Standard tuning, string index 0 = 6th string (low E) … 5 = 1st string (high E), as in the data files.
  const OPEN_PC = [4, 9, 2, 7, 11, 4];
  const STRING_NAMES = ["E", "A", "D", "G", "B", "e"];
  const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
  const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
  // Semitones of each scale degree above the root, before accidentals.
  const DEGREE_SEMI = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 9: 2, 11: 5, 13: 9 };

  // Chord formulas (degrees), display suffix and English name for each data suffix.
  // Suffixes missing here still render: their degrees come from the voicings' pitch classes.
  const SUFFIXES = {
    major: { show: "", name: "major", f: "1 3 5" },
    minor: { show: "m", name: "minor", f: "1 b3 5" },
    5: { name: "power chord", f: "1 5" },
    6: { name: "major sixth", f: "1 3 5 6" },
    m6: { name: "minor sixth", f: "1 b3 5 6" },
    "6add9": { show: "6/9", name: "six-nine", f: "1 3 5 6 9" },
    m6add9: { show: "m6/9", name: "minor six-nine", f: "1 b3 5 6 9" },
    7: { name: "dominant seventh", f: "1 3 5 b7" },
    maj7: { name: "major seventh", f: "1 3 5 7" },
    m7: { name: "minor seventh", f: "1 b3 5 b7" },
    mmaj7: { show: "m(maj7)", name: "minor major seventh", f: "1 b3 5 7" },
    m7b5: { name: "half-diminished", f: "1 b3 b5 b7" },
    dim: { name: "diminished", f: "1 b3 b5" },
    dim7: { name: "diminished seventh", f: "1 b3 b5 bb7" },
    aug: { name: "augmented", f: "1 3 #5" },
    aug7: { name: "augmented seventh", f: "1 3 #5 b7" },
    sus2: { name: "suspended second", f: "1 2 5" },
    sus4: { name: "suspended fourth", f: "1 4 5" },
    "7sus4": { name: "dominant seventh sus4", f: "1 4 5 b7" },
    add9: { name: "add nine", f: "1 3 5 9" },
    9: { name: "dominant ninth", f: "1 3 5 b7 9" },
    maj9: { name: "major ninth", f: "1 3 5 7 9" },
    m9: { name: "minor ninth", f: "1 b3 5 b7 9" },
    11: { name: "dominant eleventh", f: "1 3 5 b7 9 11" },
    m11: { name: "minor eleventh", f: "1 b3 5 b7 9 11" },
    13: { name: "dominant thirteenth", f: "1 3 5 b7 9 13" },
    maj13: { name: "major thirteenth", f: "1 3 5 7 9 13" },
    "7b5": { name: "seventh flat five", f: "1 3 b5 b7" },
    "7b9": { name: "seventh flat nine", f: "1 3 5 b7 b9" },
    "7#9": { name: "seventh sharp nine", f: "1 3 5 b7 #9" },
  };

  function parseFret(c) {
    if (c === "x") return -1;
    const code = c.charCodeAt(0);
    if (code >= 48 && code <= 57) return code - 48;
    if (code >= 97 && code <= 122) return code - 97 + 10;
    return -1;
  }
  const mod12 = (n) => ((n % 12) + 12) % 12;

  function rootPc(root) {
    const i = LETTERS.indexOf(root[0]);
    return mod12(LETTER_PC[i] + (root.includes("#") ? 1 : 0) - (root.slice(1).includes("b") ? 1 : 0));
  }

  // "b3" -> { num: 3, acc: -1 }
  function parseDegree(d) {
    const m = /^([b#]*)(\d+)$/.exec(d);
    const acc = [...m[1]].reduce((a, c) => a + (c === "#" ? 1 : -1), 0);
    return { num: Number(m[2]), acc };
  }

  // Spell a degree above the root with the right letter: C + b3 = Eb, A# + 3 = C## …
  function spell(root, degree) {
    const { num, acc } = parseDegree(degree);
    const li = (LETTERS.indexOf(root[0]) + num - 1) % 7;
    const target = mod12(rootPc(root) + DEGREE_SEMI[num] + acc);
    let diff = mod12(target - LETTER_PC[li]);
    if (diff > 6) diff -= 12;
    const name = LETTERS[li] + (diff > 0 ? "#".repeat(diff) : "b".repeat(-diff));
    // Guitar charts avoid double accidentals and E#/B#/Cb/Fb: A#maj7 reads A# D F A, not A# C## E# G##.
    if (Math.abs(diff) > 1 || ["E#", "B#", "Cb", "Fb"].includes(name)) {
      return (root.includes("b") ? FLAT_NAMES : SHARP_NAMES)[target];
    }
    return name;
  }
  const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

  const DEFAULT_DEGREE = ["1", "b9", "9", "b3", "3", "11", "b5", "5", "#5", "13", "b7", "7"];
  const SIMPLE_DEGREE = ["1", "b2", "2", "b3", "3", "4", "b5", "5", "#5", "6", "b7", "7"];

  function degreeSemis(d) {
    const { num, acc } = parseDegree(d);
    return mod12(DEGREE_SEMI[num] + acc);
  }

  function parsePosition(raw, index) {
    const frets = raw.frets.split("").map(parseFret);
    const fingers = raw.fingers.split("").map((c) => parseInt(c, 10) || 0);
    const played = frets.filter((f) => f >= 0);
    const fretted = frets.filter((f) => f > 0);
    const lo = fretted.length ? Math.min(...fretted) : 0;
    const hi = fretted.length ? Math.max(...fretted) : 0;
    const anchor = Math.min(...played);
    return {
      raw, index, frets, fingers, lo, hi, anchor,
      open: frets.some((f) => f === 0),
      strings: played.length,
      span: hi - lo,
      barres: raw.barres ? String(raw.barres).split(",").map((b) => parseInt(b, 10)) : [],
      // Shape key: the same grip moved by octaves (an open C and the C shape at the 12th fret) shares it.
      key: frets.map((f) => (f < 0 ? "x" : f - anchor)).join(","),
    };
  }

  function chordInfo(file, { count = 5, shapes = null } = {}) {
    const root = file.key;
    const suffix = file.suffix;
    const meta = SUFFIXES[suffix] || {};
    const positions = file.positions.map((p, i) => parsePosition(p, i));

    // Chord tones: the formula if known, otherwise every pitch class the voicings use.
    let degrees;
    if (meta.f) degrees = meta.f.split(" ");
    else {
      const pcs = new Set();
      for (const p of positions) p.frets.forEach((f, s) => f >= 0 && pcs.add(mod12(OPEN_PC[s] + f - rootPc(root))));
      degrees = [...pcs].sort((a, b) => a - b).map((s) => (/(9|11|13)/.test(suffix) ? DEFAULT_DEGREE : SIMPLE_DEGREE)[s]);
    }
    const tones = degrees.map((d) => ({ degree: d, note: spell(root, d), semis: degreeSemis(d) }));
    const toneOf = (pc) => tones.find((t) => t.semis === mod12(pc - rootPc(root)));

    let picked;
    if (shapes && shapes.length) {
      picked = shapes.map((n) => positions[n - 1]).filter(Boolean);
    } else {
      // Data order is roughly "most common first". Walk it and keep grips that are playable, full enough,
      // new (not an octave copy of one already picked) and in a different region of the neck.
      picked = [];
      for (const p of positions) {
        if (picked.length >= count) break;
        if (p.hi > 15 || p.strings < 4 || p.span > 4) continue;
        if (picked.some((q) => q.key === p.key || Math.abs(q.anchor - p.anchor) < 2)) continue;
        picked.push(p);
      }
      picked.sort((a, b) => a.anchor - b.anchor || a.index - b.index);
    }

    for (const p of picked) {
      p.notes = p.frets.map((f, s) => (f < 0 ? null : toneOf(OPEN_PC[s] + f) || { degree: "?", note: "?" }));
      const bass = p.frets.findIndex((f) => f >= 0);
      p.bassString = 6 - bass;
      p.bassTone = p.notes[bass];
      p.tab = p.frets.map((f) => (f < 0 ? "x" : String(f)));
      p.title = p.open && p.hi <= 4 ? "Open position" : `${ordinal(p.lo)} fret${p.barres.length ? " barre" : ""}`;
    }

    const show = meta.show != null ? meta.show : suffix;
    return {
      root, suffix, show, name: root + show,
      fullName: meta.name ? `${root} ${meta.name}` : `${root}${suffix}`,
      tones, total: positions.length, shapes: picked,
    };
  }

  function ordinal(n) {
    const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th";
    return n + s;
  }

  const DEGREE_WORD = (d) => {
    if (d === "1") return "Root";
    const { num, acc } = parseDegree(d);
    const pre = acc > 0 ? "#".repeat(acc) : "b".repeat(-acc);
    return pre + ordinal(num);
  };

  globalThis.ChordKit = { chordInfo, parseFret, spell, ordinal, DEGREE_WORD, STRING_NAMES, OPEN_PC };
})();
