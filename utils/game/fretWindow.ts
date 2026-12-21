/** Which frets a game fretboard shows. */
export interface FretWindow {
  start: number;
  count: number;
}

/** The highest fret a window may reach when the player moves it along the neck. */
export const MAX_WINDOW_FRET = 20;
export const CHORD_WINDOW = 5;
export const SCALE_WINDOW = 7;

/** A chord diagram's window: from the nut when the shape fits there, else from its lowest fret. */
export function chordWindow(frets: readonly number[], count = CHORD_WINDOW): FretWindow {
  const pressed = frets.filter((fret) => fret > 0);
  if (pressed.length === 0) return { start: 1, count };
  const low = Math.min(...pressed);
  const high = Math.max(...pressed);
  if (high <= count) return { start: 1, count };
  return { start: low, count: Math.max(count, high - low + 1) };
}

/** A scale pattern's window, a fret of room on either side (from the nut near it). */
export function scaleWindow(frets: readonly number[], count = SCALE_WINDOW): FretWindow {
  const fretted = frets.filter((fret) => fret > 0);
  if (fretted.length === 0) return { start: 1, count };
  const low = Math.min(...fretted);
  const high = Math.max(...fretted);
  const start = low <= 2 ? 1 : low - 1;
  return { start, count: Math.max(count, high + 1 - start + 1) };
}

/** Moves a window by `delta` frets, keeping it on the neck. */
export function shiftWindow(window: FretWindow, delta: number): FretWindow {
  const maxStart = Math.max(1, MAX_WINDOW_FRET - window.count + 1);
  return { ...window, start: Math.min(maxStart, Math.max(1, window.start + delta)) };
}
