import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import AppText from "@/components/AppText";
import GamePlay from "@/components/game/GamePlay";
import GameResult from "@/components/game/GameResult";
import GameSetup from "@/components/game/GameSetup";
import { useColors } from "@/contexts/ThemeContext";
import { gameRecordKey, useGameRecords } from "@/hooks/useGameRecords";
import { GameSettings, useGameSession } from "@/hooks/useGameSession";

/** Widest the game lays out, so an iPad shows a guitar-sized fretboard rather than a stretched one. */
const MAX_CONTENT_WIDTH = 560;

/** The chord and scale games, on their own screen: setup, a round of questions, results. */
export default function GameScreen() {
  const { t } = useTranslation("common");
  const colors = useColors();
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const { type } = useLocalSearchParams<{ type?: string }>();
  const contentWidth = Math.min(windowWidth - 32, MAX_CONTENT_WIDTH);

  const { records, saveRound } = useGameRecords();
  const [isNewBest, setIsNewBest] = useState(false);

  const handleRoundEnd = useCallback(
    (settings: GameSettings, score: number, bestStreak: number) => {
      const { isNewBest: beat } = saveRound(
        gameRecordKey(settings.kind, settings.mode, settings.level),
        score,
        bestStreak
      );
      setIsNewBest(beat);
    },
    [saveRound]
  );

  const session = useGameSession(type === "scale" ? "scale" : "chord", handleRoundEnd);
  const { settings, phase } = session;

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/chords");
  };

  const title = t(settings.kind === "chord" ? "game.chordGame" : "game.scaleGame");

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <Pressable
          testID="game-back"
          accessibilityRole="button"
          accessibilityLabel={t("game.close")}
          hitSlop={12}
          onPress={phase === "playing" ? session.backToSetup : leave}
          style={styles.headerButton}
        >
          <Ionicons name={phase === "playing" ? "close" : "chevron-back"} size={26} color={colors.text} />
        </Pressable>
        <View style={styles.headerCenter}>
          <AppText style={[styles.title, { color: colors.text }]}>{title}</AppText>
          {phase !== "setup" && (
            <AppText style={[styles.subtitle, { color: colors.textSecondary }]}>
              {t(
                settings.mode === "identify"
                  ? settings.kind === "chord" ? "game.identifyMode" : "scaleGame.identifyMode"
                  : settings.kind === "chord" ? "game.playMode" : "scaleGame.playMode"
              )}{" "}
              · Lv.{settings.level}
            </AppText>
          )}
        </View>
        <View style={styles.headerButton} />
      </View>

      {phase === "setup" && (
        <GameSetup
          settings={settings}
          records={records}
          width={contentWidth}
          onChange={session.updateSettings}
          onStart={session.start}
        />
      )}
      {phase === "playing" && session.question && (
        <GamePlay key={session.questionNumber} session={session} width={contentWidth} />
      )}
      {phase === "result" && (
        <GameResult
          width={contentWidth}
          results={session.results}
          score={session.score}
          bestStreak={session.bestStreak}
          record={records[gameRecordKey(settings.kind, settings.mode, settings.level)]}
          isNewBest={isNewBest}
          onRetry={session.start}
          onSettings={session.backToSetup}
          onExit={leave}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  headerButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
});
