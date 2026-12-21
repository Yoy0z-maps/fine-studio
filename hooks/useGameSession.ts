import * as Haptics from "expo-haptics";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AnswerState,
  GameKind,
  GameLevel,
  GameMode,
  GameQuestion,
  ROUND_LENGTH,
  RoundEntry,
} from "@/types/game";
import { ChordGrade, getChordPool, gradeChord, makeChordQuestion } from "@/utils/game/chordGame";
import { Deck } from "@/utils/game/deck";
import {
  CHORD_WINDOW,
  FretWindow,
  SCALE_WINDOW,
  chordWindow,
  scaleWindow,
  shiftWindow as shifted,
} from "@/utils/game/fretWindow";
import {
  ScaleGrade,
  getScalePool,
  gradeScale,
  makeScaleQuestion,
  noteKey,
} from "@/utils/game/scaleGame";

export interface GameSettings {
  kind: GameKind;
  mode: GameMode;
  level: GameLevel;
}

export type GamePhase = "setup" | "playing" | "result";

const MUTED = [-1, -1, -1, -1, -1, -1];
/** How long a right answer stays up before the next question. */
const CORRECT_PAUSE_MS = 1100;

const haptic = (kind: "select" | "success" | "error") => {
  const done = () => {};
  if (kind === "select") Haptics.selectionAsync().catch(done);
  else
    Haptics.notificationAsync(
      kind === "success" ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error
    ).catch(done);
};

/** The run of right answers the round ends on, and its longest. */
export function streaks(results: readonly RoundEntry[]): { current: number; best: number } {
  let current = 0;
  let best = 0;
  for (const entry of results) {
    current = entry.correct ? current + 1 : 0;
    best = Math.max(best, current);
  }
  return { current, best };
}

/** The answer option a question's right answer is listed under. */
export const answerOptionId = (question: GameQuestion) =>
  question.kind === "chord" ? question.id : `${question.scaleType}:${question.rootPc}`;

function questionWindow(question: GameQuestion, mode: GameMode): FretWindow {
  if (question.kind === "chord") {
    return mode === "identify" ? chordWindow(question.voicing.frets) : { start: 1, count: CHORD_WINDOW };
  }
  if (mode === "play" && !question.autoWindow) return { start: 1, count: SCALE_WINDOW };
  return scaleWindow(question.notes.map((note) => note.fret));
}

/**
 * One game: settings, a round of ROUND_LENGTH questions drawn without repeats, the player's input
 * and grading, streaks, and the end-of-round summary.
 */
export function useGameSession(
  initialKind: GameKind,
  onRoundEnd?: (settings: GameSettings, score: number, bestStreak: number) => void
) {
  const [settings, setSettings] = useState<GameSettings>({ kind: initialKind, mode: "identify", level: 1 });
  const [phase, setPhase] = useState<GamePhase>("setup");
  const [question, setQuestion] = useState<GameQuestion | null>(null);
  const [questionNumber, setQuestionNumber] = useState(0);
  const [results, setResults] = useState<RoundEntry[]>([]);
  const [answerState, setAnswerState] = useState<AnswerState>("pending");
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [chordFrets, setChordFrets] = useState<number[]>(MUTED);
  const [scaleTaps, setScaleTaps] = useState<ReadonlySet<string>>(new Set());
  const [chordGrade, setChordGrade] = useState<ChordGrade | null>(null);
  const [scaleGrade, setScaleGrade] = useState<ScaleGrade | null>(null);
  const [fretWindow, setFretWindow] = useState<FretWindow>({ start: 1, count: CHORD_WINDOW });

  // Read by timers and handlers, which may run after a render they didn't see.
  const live = useRef({ settings, questionNumber, results, phase });
  const onRoundEndRef = useRef(onRoundEnd);
  useLayoutEffect(() => {
    live.current = { settings, questionNumber, results, phase };
    onRoundEndRef.current = onRoundEnd;
  });

  const deckRef = useRef<Deck<number> | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const showQuestion = useCallback((next: GameQuestion, mode: GameMode, number: number) => {
    setQuestion(next);
    setQuestionNumber(number);
    setAnswerState("pending");
    setSelectedOption(null);
    setChordFrets(MUTED);
    setScaleTaps(new Set());
    setChordGrade(null);
    setScaleGrade(null);
    setFretWindow(questionWindow(next, mode));
  }, []);

  const drawQuestion = useCallback((current: GameSettings): GameQuestion | null => {
    if (current.kind === "chord") {
      const pool = getChordPool(current.level);
      const index = deckRef.current?.draw();
      return index == null ? null : makeChordQuestion(pool[index], pool);
    }
    const pool = getScalePool(current.level);
    const index = deckRef.current?.draw();
    return index == null ? null : makeScaleQuestion(pool.candidates[index], pool);
  }, []);

  const start = useCallback(() => {
    clearTimer();
    const current = live.current.settings;
    const size =
      current.kind === "chord"
        ? getChordPool(current.level).length
        : getScalePool(current.level).candidates.length;
    deckRef.current = new Deck(Array.from({ length: size }, (_, i) => i));
    const first = drawQuestion(current);
    if (!first) return;
    setResults([]);
    setPhase("playing");
    showQuestion(first, current.mode, 1);
  }, [clearTimer, drawQuestion, showQuestion]);

  const next = useCallback(() => {
    clearTimer();
    const { settings: current, questionNumber: number, results: done, phase: now } = live.current;
    if (now !== "playing") return;
    if (number >= ROUND_LENGTH) {
      setPhase("result");
      onRoundEndRef.current?.(current, done.filter((entry) => entry.correct).length, streaks(done).best);
      return;
    }
    const upcoming = drawQuestion(current);
    if (upcoming) showQuestion(upcoming, current.mode, number + 1);
  }, [clearTimer, drawQuestion, showQuestion]);

  const finishAnswer = useCallback(
    (current: GameQuestion, correct: boolean) => {
      haptic(correct ? "success" : "error");
      setAnswerState(correct ? "correct" : "wrong");
      setResults((previous) => [...previous, { id: current.id, label: current.label, correct }]);
      if (correct) timerRef.current = setTimeout(next, CORRECT_PAUSE_MS);
    },
    [next]
  );

  const chooseOption = useCallback(
    (optionId: string) => {
      if (!question || answerState !== "pending") return;
      setSelectedOption(optionId);
      finishAnswer(question, optionId === answerOptionId(question));
    },
    [question, answerState, finishAnswer]
  );

  const tapFret = useCallback(
    (string: number, fret: number) => {
      if (!question || answerState !== "pending" || live.current.settings.mode !== "play") return;
      haptic("select");
      if (question.kind === "chord") {
        const index = 6 - string; // frets[0] is the 6th string
        setChordFrets((previous) => {
          const updated = previous.slice();
          const current = updated[index];
          // The gutter toggles open/muted; a fret toggles itself.
          updated[index] = fret === 0 ? (current === 0 ? -1 : 0) : current === fret ? -1 : fret;
          return updated;
        });
      } else {
        const key = noteKey(string, fret);
        setScaleTaps((previous) => {
          const updated = new Set(previous);
          if (updated.has(key)) updated.delete(key);
          else updated.add(key);
          return updated;
        });
      }
    },
    [question, answerState]
  );

  const clearInput = useCallback(() => {
    if (answerState !== "pending") return;
    setChordFrets(MUTED);
    setScaleTaps(new Set());
  }, [answerState]);

  const check = useCallback(() => {
    if (!question || answerState !== "pending") return;
    if (question.kind === "chord") {
      const grade = gradeChord(question, chordFrets);
      setChordGrade(grade);
      if (!grade.correct) setFretWindow(chordWindow(grade.reference.frets));
      finishAnswer(question, grade.correct);
    } else {
      const grade = gradeScale(question, scaleTaps);
      setScaleGrade(grade);
      if (!grade.correct) setFretWindow(scaleWindow(question.notes.map((note) => note.fret)));
      finishAnswer(question, grade.correct);
    }
  }, [question, answerState, chordFrets, scaleTaps, finishAnswer]);

  const moveWindow = useCallback((delta: number) => {
    setFretWindow((current) => shifted(current, delta));
  }, []);

  const backToSetup = useCallback(() => {
    clearTimer();
    setPhase("setup");
    setQuestion(null);
  }, [clearTimer]);

  const updateSettings = useCallback((change: Partial<GameSettings>) => {
    setSettings((current) => ({ ...current, ...change }));
  }, []);

  const score = results.filter((entry) => entry.correct).length;
  const { current: streak, best: bestStreak } = streaks(results);

  return {
    settings,
    updateSettings,
    phase,
    question,
    questionNumber,
    results,
    score,
    streak,
    bestStreak,
    answerState,
    selectedOption,
    chordFrets,
    scaleTaps,
    chordGrade,
    scaleGrade,
    fretWindow,
    start,
    next,
    chooseOption,
    tapFret,
    clearInput,
    check,
    moveWindow,
    backToSetup,
  };
}

export type GameSession = ReturnType<typeof useGameSession>;
