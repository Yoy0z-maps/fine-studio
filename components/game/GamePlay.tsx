import Ionicons from "@expo/vector-icons/Ionicons";
import React, { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useTranslation } from "react-i18next";
import AppText from "@/components/AppText";
import ChordName from "@/components/ChordName";
import GameFretboard, {
  BLUE_NOTE_COLOR,
  CORRECT_COLOR,
  FretBarre,
  FretMarker,
  MISSED_COLOR,
} from "@/components/game/GameFretboard";
import { useColors } from "@/contexts/ThemeContext";
import { answerOptionId, GameSession } from "@/hooks/useGameSession";
import { ChordQuestion, ChordVoicing, ROUND_LENGTH, ScaleQuestion } from "@/types/game";
import { NOTE_COLOR, ROOT_COLOR } from "@/types/scale";
import { chordToneNames, GUITAR_OPEN_MIDI } from "@/utils/chords/chordTheory";
import { mod12, spellBass, spellInterval } from "@/utils/music/noteNames";

const STRING_LABELS = ["E", "A", "D", "G", "B", "E"]; // 6th string first

/** The root as the chord's (first) name writes it: "F#" in "F#7 / Gb7". */
const rootName = (question: ChordQuestion) => /^[A-G][#b]?/.exec(question.names[0])?.[0] ?? question.root;

function voicingMarkers(voicing: ChordVoicing): {
  markers: FretMarker[];
  stringMarks: Partial<Record<number, "x" | "o">>;
  barres: FretBarre[];
} {
  const markers: FretMarker[] = [];
  const stringMarks: Partial<Record<number, "x" | "o">> = {};
  voicing.frets.forEach((fret, index) => {
    const string = 6 - index;
    if (fret < 0) stringMarks[string] = "x";
    else if (fret === 0) stringMarks[string] = "o";
    else markers.push({ string, fret, kind: "finger", finger: voicing.fingers[index] || undefined });
  });
  const barres = voicing.barres.flatMap((fret) => {
    const strings = voicing.frets.flatMap((f, index) => (f === fret ? [6 - index] : []));
    return strings.length >= 2 ? [{ fret, from: Math.min(...strings), to: Math.max(...strings) }] : [];
  });
  return { markers, stringMarks, barres };
}

function userStringMarks(frets: readonly number[]): Partial<Record<number, "x" | "o">> {
  const marks: Partial<Record<number, "x" | "o">> = {};
  frets.forEach((fret, index) => {
    if (fret < 0) marks[6 - index] = "x";
    else if (fret === 0) marks[6 - index] = "o";
  });
  return marks;
}

interface GamePlayProps {
  session: GameSession;
  width: number;
}

export default function GamePlay({ session, width }: GamePlayProps) {
  const { t } = useTranslation("common");
  const colors = useColors();
  const question = session.question!;
  const { mode } = session.settings;
  const answered = session.answerState !== "pending";
  const isLast = session.questionNumber >= ROUND_LENGTH;
  // After a wrong chord, flip between the right shape and what was played.
  const [view, setView] = useState<"answer" | "yours">("answer");
  const scrollRef = useRef<ScrollView>(null);

  // ===== Fretboard content =====
  let markers: FretMarker[] = [];
  let stringMarks: Partial<Record<number, "x" | "o">> | undefined;
  let barres: FretBarre[] | undefined;

  if (question.kind === "chord") {
    if (mode === "identify") {
      ({ markers, stringMarks, barres } = voicingMarkers(question.voicing));
    } else if (session.answerState === "wrong" && view === "answer" && session.chordGrade) {
      ({ markers, stringMarks, barres } = voicingMarkers(session.chordGrade.reference));
    } else {
      const grade = session.chordGrade;
      const wrongStrings = new Set(grade?.wrongStrings ?? []);
      if (grade?.bassNotRoot) {
        // The note that made it an inversion.
        let lowest = -1;
        session.chordFrets.forEach((fret, index) => {
          if (fret < 0) return;
          if (lowest < 0 || GUITAR_OPEN_MIDI[index] + fret < GUITAR_OPEN_MIDI[lowest] + session.chordFrets[lowest]) {
            lowest = index;
          }
        });
        if (lowest >= 0) wrongStrings.add(lowest);
      }
      markers = session.chordFrets.flatMap((fret, index) =>
        fret > 0
          ? [{
              string: 6 - index,
              fret,
              kind: !answered ? "user" : wrongStrings.has(index) ? "wrong" : "correct",
            } as FretMarker]
          : []
      );
      stringMarks = userStringMarks(session.chordFrets);
    }
  } else if (mode === "identify") {
    const colored = question.showHints || answered;
    markers = question.notes.map((note) => ({
      string: note.string,
      fret: note.fret,
      kind: !colored ? "plain" : note.root ? "root" : note.blue ? "blue" : "note",
    }));
  } else if (!answered) {
    markers = [...session.scaleTaps].map((key) => {
      const [string, fret] = key.split("-").map(Number);
      return { string, fret, kind: "user" };
    });
  } else if (session.scaleGrade) {
    const toMarker = (kind: FretMarker["kind"]) => (key: string): FretMarker => {
      const [string, fret] = key.split("-").map(Number);
      return { string, fret, kind };
    };
    const grade = session.scaleGrade;
    markers = [
      ...grade.missed.map(toMarker("missed")),
      ...grade.extra.map(toMarker("extra")),
      ...grade.hit.map(toMarker("correct")),
      ...grade.wrong.map(toMarker("wrong")),
    ];
  }

  return (
    <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={{ width }}>
        <Progress session={session} />

        {/* Prompt */}
        <View style={styles.prompt}>
          {mode === "play" ? (
            <>
              <ChordName
                names={question.names}
                style={[question.kind === "chord" ? styles.bigName : styles.scaleName, { color: colors.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              />
              {question.kind === "scale" && (
                <AppText style={[styles.pattern, { color: colors.primary }]}>
                  {t("game.pattern", { number: question.patternNumber })}
                </AppText>
              )}
              <AppText style={[styles.promptText, { color: colors.textSecondary }]}>
                {question.kind === "chord" ? t("game.playChord") : t("scaleGame.playScale")}
              </AppText>
            </>
          ) : (
            <AppText style={[styles.question, { color: colors.text }]}>
              {question.kind === "chord" ? t("game.whatChord") : t("scaleGame.whatScale")}
            </AppText>
          )}
        </View>

        <Animated.View key={session.questionNumber} entering={FadeIn.duration(250)}>
          <GameFretboard
            width={width}
            startFret={session.fretWindow.start}
            fretCount={session.fretWindow.count}
            markers={markers}
            stringMarks={stringMarks}
            barres={barres}
            onPress={mode === "play" && !answered ? session.tapFret : undefined}
          />
        </Animated.View>

        {question.kind === "scale" && mode === "identify" && (question.showHints || answered) && (
          <Legend
            items={[
              { color: ROOT_COLOR, label: t("game.legend.root") },
              { color: NOTE_COLOR, label: t("game.legend.note") },
              ...(question.notes.some((note) => note.blue)
                ? [{ color: BLUE_NOTE_COLOR, label: t("game.legend.blue") }]
                : []),
            ]}
          />
        )}

        {mode === "play" && (
          <View style={styles.playTools}>
            <WindowControl session={session} />
            {question.kind === "chord" && <TabReadout frets={session.chordFrets} />}
          </View>
        )}

        {mode === "play" && !answered && (
          <AppText style={[styles.hint, { color: colors.textSecondary }]}>
            {question.kind === "chord"
              ? t("game.playHint")
              : !question.autoWindow
              ? t("scaleGame.findPattern")
              : ""}
          </AppText>
        )}

        {/* Answering */}
        {mode === "identify" && <Options session={session} />}
        {mode === "play" && !answered && (
          <View style={styles.actions}>
            <Pressable
              testID="game-clear"
              accessibilityRole="button"
              style={({ pressed }) => [styles.secondaryBtn, { backgroundColor: colors.surface }, pressed && styles.pressed]}
              onPress={session.clearInput}
            >
              <Ionicons name="backspace-outline" size={18} color={colors.text} />
              <AppText style={[styles.secondaryText, { color: colors.text }]}>{t("game.clear")}</AppText>
            </Pressable>
            <Pressable
              testID="game-check"
              accessibilityRole="button"
              style={({ pressed }) => [styles.primaryBtn, { backgroundColor: colors.primary }, pressed && styles.pressed]}
              onPress={session.check}
            >
              <AppText style={[styles.primaryText, { color: colors.background }]}>{t("game.check")}</AppText>
            </Pressable>
          </View>
        )}

        {answered && (
          // Bring the verdict and the next button into view on short screens.
          <View onLayout={() => scrollRef.current?.scrollToEnd({ animated: true })}>
            <Feedback
              session={session}
              question={question}
              view={view}
              onViewChange={setView}
              isLast={isLast}
            />
          </View>
        )}
      </View>
    </ScrollView>
  );
}

function Progress({ session }: { session: GameSession }) {
  const { t } = useTranslation("common");
  const colors = useColors();
  return (
    <View style={styles.progress}>
      <View style={styles.progressTop}>
        <AppText style={[styles.progressText, { color: colors.text }]}>
          {session.questionNumber} / {ROUND_LENGTH}
        </AppText>
        {session.streak >= 2 && (
          <Animated.View entering={FadeIn} style={[styles.streak, { backgroundColor: "#FF6D0026" }]}>
            <Ionicons name="flame" size={14} color="#FF9100" />
            <AppText style={styles.streakText}>{t("game.streak", { count: session.streak })}</AppText>
          </Animated.View>
        )}
      </View>
      <View style={styles.segments}>
        {Array.from({ length: ROUND_LENGTH }, (_, i) => {
          const result = session.results[i];
          const current = i === session.questionNumber - 1 && !result;
          return (
            <View
              key={i}
              style={[
                styles.segmentBar,
                {
                  backgroundColor: result
                    ? result.correct
                      ? CORRECT_COLOR
                      : colors.red
                    : current
                    ? colors.primary
                    : colors.surface,
                  opacity: current ? 0.6 : 1,
                },
              ]}
            />
          );
        })}
      </View>
    </View>
  );
}

function Options({ session }: { session: GameSession }) {
  const colors = useColors();
  const question = session.question!;
  const answerId = answerOptionId(question);
  const answered = session.answerState !== "pending";
  return (
    <View style={styles.options}>
      {question.options.map((option, i) => {
        const isAnswer = option.id === answerId;
        const isPicked = option.id === session.selectedOption;
        const background = !answered
          ? colors.surface
          : isAnswer
          ? CORRECT_COLOR
          : isPicked
          ? colors.red
          : colors.surface;
        const textColor = answered && (isAnswer || isPicked) ? colors.background : colors.text;
        return (
          <Pressable
            key={option.id}
            testID={`game-option-${i}`}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            disabled={answered}
            onPress={() => session.chooseOption(option.id)}
            style={({ pressed }) => [
              styles.option,
              { backgroundColor: background, opacity: answered && !isAnswer && !isPicked ? 0.45 : 1 },
              pressed && styles.pressed,
            ]}
          >
            <ChordName
              names={option.names}
              style={[question.kind === "chord" ? styles.optionChord : styles.optionScale, { color: textColor }]}
              numberOfLines={2}
              adjustsFontSizeToFit
            />
          </Pressable>
        );
      })}
    </View>
  );
}

function WindowControl({ session }: { session: GameSession }) {
  const { t } = useTranslation("common");
  const colors = useColors();
  const { start, count } = session.fretWindow;
  return (
    <View style={[styles.window, { backgroundColor: colors.surface }]}>
      <Pressable
        testID="game-window-lower"
        accessibilityRole="button"
        accessibilityLabel={t("game.moveLower")}
        hitSlop={8}
        disabled={start <= 1}
        onPress={() => session.moveWindow(-1)}
        style={[styles.windowBtn, start <= 1 && styles.disabled]}
      >
        <Ionicons name="caret-back" size={18} color={colors.text} />
      </Pressable>
      <AppText style={[styles.windowText, { color: colors.text }]}>
        {t("game.fretRange", { from: start, to: start + count - 1 })}
      </AppText>
      <Pressable
        testID="game-window-higher"
        accessibilityRole="button"
        accessibilityLabel={t("game.moveHigher")}
        hitSlop={8}
        onPress={() => session.moveWindow(1)}
        style={styles.windowBtn}
      >
        <Ionicons name="caret-forward" size={18} color={colors.text} />
      </Pressable>
    </View>
  );
}

/** What's fretted, string by string, as tab would write it: x 3 2 0 1 0. */
function TabReadout({ frets }: { frets: readonly number[] }) {
  const colors = useColors();
  return (
    <View style={[styles.tab, { backgroundColor: colors.surface }]}>
      {frets.map((fret, index) => (
        <View key={index} style={styles.tabCell}>
          <AppText style={[styles.tabString, { color: colors.textSecondary }]}>{STRING_LABELS[index]}</AppText>
          <AppText style={[styles.tabFret, { color: fret < 0 ? colors.textSecondary : colors.text }]}>
            {fret < 0 ? "x" : fret}
          </AppText>
        </View>
      ))}
    </View>
  );
}

function Legend({ items }: { items: { color: string; label: string; ring?: boolean }[] }) {
  const colors = useColors();
  return (
    <View style={styles.legend}>
      {items.map((item) => (
        <View key={item.label} style={styles.legendItem}>
          <View
            style={[
              styles.legendDot,
              item.ring
                ? { borderWidth: 2, borderColor: item.color }
                : { backgroundColor: item.color },
            ]}
          />
          <AppText style={[styles.legendText, { color: colors.textSecondary }]}>{item.label}</AppText>
        </View>
      ))}
    </View>
  );
}

function Feedback({
  session,
  question,
  view,
  onViewChange,
  isLast,
}: {
  session: GameSession;
  question: ChordQuestion | ScaleQuestion;
  view: "answer" | "yours";
  onViewChange: (view: "answer" | "yours") => void;
  isLast: boolean;
}) {
  const { t } = useTranslation("common");
  const colors = useColors();
  const correct = session.answerState === "correct";
  const { mode } = session.settings;
  const lines: string[] = [];

  if (question.kind === "chord" && mode === "play" && session.chordGrade) {
    const grade = session.chordGrade;
    const root = rootName(question);
    if (correct) {
      const exact = question.voicings.some((voicing) =>
        voicing.frets.every((fret, i) => fret === session.chordFrets[i])
      );
      if (!exact) lines.push(t("game.feedback.otherShape"));
    } else if (grade.sounding === 0) {
      lines.push(t("game.feedback.noNotes"));
    } else {
      if (grade.extraPitchClasses.length > 0) {
        const notes = grade.extraPitchClasses.map((pc) => spellBass(root, pc));
        lines.push(t("game.feedback.extra", { notes: notes.join(", ") }));
      }
      if (grade.missing.length > 0) {
        const notes = grade.missing.map((tone) => spellInterval(root, tone.interval, tone.degree));
        lines.push(t("game.feedback.missing", { notes: notes.join(", ") }));
      }
      if (grade.bassNotRoot) lines.push(t("game.feedback.bassNotRoot", { root }));
    }
  }

  if (question.kind === "scale" && mode === "play" && session.scaleGrade) {
    const grade = session.scaleGrade;
    lines.push(t("game.feedback.scaleCount", { hit: grade.hit.length, total: question.notes.length }));
    if (grade.missed.length) lines.push(t("game.feedback.scaleMissed", { count: grade.missed.length }));
    if (grade.wrong.length) lines.push(t("game.feedback.scaleWrong", { count: grade.wrong.length }));
    if (grade.extra.length) lines.push(t("game.feedback.scaleExtra", { count: grade.extra.length }));
  }

  const showAnswerName = !correct && mode === "identify";
  const tones = question.kind === "chord" ? chordToneNames(rootName(question), question.suffix) : null;
  const scaleNotes =
    question.kind === "scale" ? scaleToneNames(question) : null;

  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      style={[styles.feedback, { backgroundColor: colors.surface, borderColor: correct ? CORRECT_COLOR : colors.red }]}
    >
      <View style={styles.feedbackHead}>
        <Ionicons name={correct ? "checkmark-circle" : "close-circle"} size={26} color={correct ? CORRECT_COLOR : colors.red} />
        <AppText style={[styles.feedbackTitle, { color: correct ? CORRECT_COLOR : colors.red }]}>
          {correct ? t("game.correct") : t("game.wrong")}
        </AppText>
        {question.kind === "chord" && mode === "play" && !correct && session.chordGrade && session.chordGrade.sounding > 0 && (
          <View style={[styles.toggle, { backgroundColor: colors.background }]}>
            {(["answer", "yours"] as const).map((value) => (
              <Pressable
                key={value}
                testID={`game-view-${value}`}
                onPress={() => onViewChange(value)}
                style={[styles.toggleItem, view === value && { backgroundColor: colors.primary }]}
              >
                <AppText style={[styles.toggleText, { color: view === value ? colors.background : colors.textSecondary }]}>
                  {t(value === "answer" ? "game.answerView" : "game.yourView")}
                </AppText>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {showAnswerName && (
        <ChordName names={question.names} style={[styles.answerName, { color: colors.text }]} />
      )}

      {lines.map((line) => (
        <AppText key={line} style={[styles.feedbackLine, { color: colors.text }]}>
          {line}
        </AppText>
      ))}

      {tones && (
        <AppText style={[styles.tones, { color: colors.textSecondary }]}>
          {t("game.chordTones")}: <AppText style={{ color: colors.text }}>{tones.join(" · ")}</AppText>
        </AppText>
      )}
      {scaleNotes && (
        <AppText style={[styles.tones, { color: colors.textSecondary }]}>
          {t("scales.notes")}: <AppText style={{ color: colors.text }}>{scaleNotes.join(" · ")}</AppText>
        </AppText>
      )}

      {question.kind === "scale" && mode === "play" && !correct && (
        <Legend
          items={[
            { color: CORRECT_COLOR, label: t("game.legend.correct") },
            { color: colors.red, label: t("game.legend.wrong") },
            { color: MISSED_COLOR, label: t("game.legend.missed"), ring: true },
          ]}
        />
      )}

      <Pressable
        testID="game-next"
        accessibilityRole="button"
        style={({ pressed }) => [styles.nextBtn, { backgroundColor: colors.primary }, pressed && styles.pressed]}
        onPress={session.next}
      >
        <AppText style={[styles.primaryText, { color: colors.background }]}>{isLast ? t("game.seeResult") : t("game.next")}</AppText>
        <Ionicons name="arrow-forward" size={18} color={colors.background} />
      </Pressable>
    </Animated.View>
  );
}

/** A scale's notes from its root, spelled like its name: G Major -> G A B C D E F#. */
function scaleToneNames(question: ScaleQuestion): string[] {
  const root = /^[A-G][#b]?/.exec(question.names[0])?.[0] ?? "C";
  return question.pitchClasses.map((pc) => spellBass(root, mod12(pc)));
}

const styles = StyleSheet.create({
  scroll: {
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  progress: {
    marginTop: 4,
    marginBottom: 8,
  },
  progressTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    minHeight: 26,
  },
  progressText: {
    fontSize: 15,
    fontWeight: "700",
  },
  streak: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  streakText: {
    color: "#FF9100",
    fontSize: 13,
    fontWeight: "700",
  },
  segments: {
    flexDirection: "row",
    gap: 4,
  },
  segmentBar: {
    flex: 1,
    height: 6,
    borderRadius: 3,
  },
  prompt: {
    alignItems: "center",
    minHeight: 72,
    justifyContent: "center",
    marginVertical: 10,
  },
  question: {
    fontSize: 20,
    fontWeight: "700",
  },
  bigName: {
    fontSize: 44,
    fontWeight: "800",
  },
  scaleName: {
    fontSize: 30,
    fontWeight: "800",
  },
  pattern: {
    fontSize: 15,
    fontWeight: "700",
    marginTop: 2,
  },
  promptText: {
    fontSize: 14,
    marginTop: 6,
  },
  playTools: {
    marginTop: 10,
    gap: 10,
  },
  window: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  windowBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  windowText: {
    fontSize: 14,
    fontWeight: "600",
  },
  disabled: {
    opacity: 0.3,
  },
  tab: {
    flexDirection: "row",
    borderRadius: 12,
    paddingVertical: 8,
  },
  tabCell: {
    flex: 1,
    alignItems: "center",
  },
  tabString: {
    fontSize: 11,
    fontWeight: "600",
  },
  tabFret: {
    fontSize: 17,
    fontWeight: "700",
    marginTop: 2,
  },
  hint: {
    fontSize: 12,
    textAlign: "center",
    marginTop: 10,
    minHeight: 16,
  },
  options: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 16,
  },
  option: {
    width: "48.5%",
    minHeight: 60,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  optionChord: {
    fontSize: 20,
    fontWeight: "700",
    textAlign: "center",
  },
  optionScale: {
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 14,
    paddingVertical: 15,
  },
  secondaryText: {
    fontSize: 16,
    fontWeight: "600",
  },
  primaryBtn: {
    flex: 2,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    paddingVertical: 15,
  },
  primaryText: {
    fontSize: 16,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.75,
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 14,
    marginTop: 8,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  legendText: {
    fontSize: 12,
  },
  feedback: {
    marginTop: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 16,
    gap: 8,
  },
  feedbackHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  feedbackTitle: {
    fontSize: 20,
    fontWeight: "800",
    flex: 1,
  },
  toggle: {
    flexDirection: "row",
    borderRadius: 10,
    padding: 3,
  },
  toggleItem: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: "700",
  },
  answerName: {
    fontSize: 24,
    fontWeight: "800",
  },
  feedbackLine: {
    fontSize: 14,
    lineHeight: 20,
  },
  tones: {
    fontSize: 14,
  },
  nextBtn: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
    paddingVertical: 13,
  },
});
