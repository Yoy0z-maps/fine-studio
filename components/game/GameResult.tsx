import Ionicons from "@expo/vector-icons/Ionicons";
import React from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { useTranslation } from "react-i18next";
import AppText from "@/components/AppText";
import { CORRECT_COLOR } from "@/components/game/GameFretboard";
import { useColors } from "@/contexts/ThemeContext";
import { GameRecord, ROUND_LENGTH, RoundEntry } from "@/types/game";

interface GameResultProps {
  width: number;
  results: RoundEntry[];
  score: number;
  bestStreak: number;
  record?: GameRecord;
  isNewBest: boolean;
  onRetry: () => void;
  onSettings: () => void;
  onExit: () => void;
}

const RING = 150;
const STROKE = 12;

export default function GameResult({
  width,
  results,
  score,
  bestStreak,
  record,
  isNewBest,
  onRetry,
  onSettings,
  onExit,
}: GameResultProps) {
  const { t } = useTranslation("common");
  const colors = useColors();
  const ratio = score / ROUND_LENGTH;
  const radius = (RING - STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const missed = results.filter((entry) => !entry.correct);
  const message =
    score === ROUND_LENGTH
      ? t("game.perfect")
      : ratio >= 0.7
      ? t("game.resultGreat")
      : ratio >= 0.4
      ? t("game.resultGood")
      : t("game.resultTryAgain");

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={{ width }}>
        <Animated.View entering={ZoomIn.duration(300)} style={styles.ringWrap}>
          <Svg width={RING} height={RING}>
            <Circle cx={RING / 2} cy={RING / 2} r={radius} stroke={colors.surface} strokeWidth={STROKE} fill="none" />
            <Circle
              cx={RING / 2}
              cy={RING / 2}
              r={radius}
              stroke={score === ROUND_LENGTH ? CORRECT_COLOR : colors.primary}
              strokeWidth={STROKE}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${circumference * ratio} ${circumference}`}
              rotation={-90}
              origin={`${RING / 2}, ${RING / 2}`}
            />
          </Svg>
          <View style={styles.ringLabel}>
            <AppText style={[styles.score, { color: colors.text }]}>{score}</AppText>
            <AppText style={[styles.total, { color: colors.textSecondary }]}>/ {ROUND_LENGTH}</AppText>
          </View>
        </Animated.View>

        <AppText style={[styles.message, { color: colors.text }]}>{message}</AppText>
        {isNewBest && (
          <Animated.View entering={ZoomIn.delay(250)} style={[styles.badge, { backgroundColor: colors.yellow }]}>
            <Ionicons name="sparkles" size={14} color="#222" />
            <AppText style={styles.badgeText}>{t("game.newRecord")}</AppText>
          </Animated.View>
        )}

        <View style={styles.stats}>
          <Stat label={t("game.accuracy")} value={`${Math.round(ratio * 100)}%`} />
          <Stat label={t("game.bestStreak")} value={String(bestStreak)} />
          <Stat label={t("game.bestScore")} value={record ? `${record.bestScore}/${ROUND_LENGTH}` : "-"} />
        </View>

        <AppText style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t("game.review")}</AppText>
        {missed.length > 0 ? (
          <View style={styles.missed}>
            {missed.map((entry, i) => (
              <View key={`${entry.id}-${i}`} style={[styles.missedChip, { backgroundColor: colors.surface }]}>
                <AppText style={[styles.missedText, { color: colors.text }]}>{entry.label}</AppText>
              </View>
            ))}
          </View>
        ) : (
          <AppText style={[styles.noMistakes, { color: colors.textSecondary }]}>{t("game.noMistakes")}</AppText>
        )}

        <Pressable
          testID="game-retry"
          accessibilityRole="button"
          style={({ pressed }) => [styles.primary, { backgroundColor: colors.primary }, pressed && styles.pressed]}
          onPress={onRetry}
        >
          <Ionicons name="refresh" size={18} color={colors.background} />
          <AppText style={[styles.primaryText, { color: colors.background }]}>{t("game.retry")}</AppText>
        </Pressable>
        <View style={styles.row}>
          <Pressable
            testID="game-settings"
            accessibilityRole="button"
            style={({ pressed }) => [styles.secondary, { backgroundColor: colors.surface }, pressed && styles.pressed]}
            onPress={onSettings}
          >
            <AppText style={[styles.secondaryText, { color: colors.text }]}>{t("game.changeSettings")}</AppText>
          </Pressable>
          <Pressable
            testID="game-exit"
            accessibilityRole="button"
            style={({ pressed }) => [styles.secondary, { backgroundColor: colors.surface }, pressed && styles.pressed]}
            onPress={onExit}
          >
            <AppText style={[styles.secondaryText, { color: colors.text }]}>{t("game.exit")}</AppText>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const colors = useColors();
  return (
    <View style={[styles.stat, { backgroundColor: colors.surface }]}>
      <AppText style={[styles.statValue, { color: colors.text }]}>{value}</AppText>
      <AppText style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
  },
  ringWrap: {
    alignSelf: "center",
    width: RING,
    height: RING,
  },
  ringLabel: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
    paddingTop: RING / 2 - 30,
  },
  score: {
    fontSize: 48,
    fontWeight: "800",
  },
  total: {
    fontSize: 20,
    fontWeight: "600",
    marginLeft: 4,
  },
  message: {
    fontSize: 20,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 14,
  },
  badge: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 10,
  },
  badgeText: {
    color: "#222",
    fontSize: 13,
    fontWeight: "800",
  },
  stats: {
    flexDirection: "row",
    gap: 10,
    marginTop: 22,
  },
  stat: {
    flex: 1,
    alignItems: "center",
    borderRadius: 14,
    paddingVertical: 14,
  },
  statValue: {
    fontSize: 20,
    fontWeight: "800",
  },
  statLabel: {
    fontSize: 12,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 24,
    marginBottom: 10,
  },
  missed: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  missedChip: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  missedText: {
    fontSize: 14,
    fontWeight: "600",
  },
  noMistakes: {
    fontSize: 14,
  },
  primary: {
    marginTop: 28,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    paddingVertical: 16,
  },
  primaryText: {
    fontSize: 17,
    fontWeight: "700",
  },
  row: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },
  secondary: {
    flex: 1,
    alignItems: "center",
    borderRadius: 14,
    paddingVertical: 14,
  },
  secondaryText: {
    fontSize: 15,
    fontWeight: "600",
  },
  pressed: {
    opacity: 0.75,
  },
});
