import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import React from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import AppText from "@/components/AppText";
import { useColors } from "@/contexts/ThemeContext";
import { gameRecordKey } from "@/hooks/useGameRecords";
import { GameSettings } from "@/hooks/useGameSession";
import { GAME_LEVELS, GameKind, GameMode, GameRecord, ROUND_LENGTH } from "@/types/game";

interface GameSetupProps {
  settings: GameSettings;
  records: Record<string, GameRecord>;
  width: number;
  onChange: (change: Partial<GameSettings>) => void;
  onStart: () => void;
}

export default function GameSetup({ settings, records, width, onChange, onStart }: GameSetupProps) {
  const { t } = useTranslation("common");
  const colors = useColors();
  const { kind, mode, level } = settings;
  const record = records[gameRecordKey(kind, mode, level)];

  const modeText = (value: GameMode) =>
    kind === "chord"
      ? { title: t(value === "identify" ? "game.identifyMode" : "game.playMode"), desc: t(value === "identify" ? "game.identifyDesc" : "game.playDesc") }
      : { title: t(value === "identify" ? "scaleGame.identifyMode" : "scaleGame.playMode"), desc: t(value === "identify" ? "scaleGame.identifyDesc" : "scaleGame.playDesc") };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={{ width }}>
        {/* Chord / scale */}
        <View style={[styles.segment, { backgroundColor: colors.surface }]}>
          {(["chord", "scale"] as GameKind[]).map((value) => {
            const active = kind === value;
            return (
              <Pressable
                key={value}
                testID={`game-kind-${value}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[styles.segmentItem, active && { backgroundColor: colors.primary }]}
                onPress={() => onChange({ kind: value })}
              >
                <AppText style={[styles.segmentText, { color: active ? colors.background : colors.textSecondary }]}>
                  {t(value === "chord" ? "game.chordGame" : "game.scaleGame")}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {/* Mode */}
        <AppText style={[styles.label, { color: colors.textSecondary }]}>{t("game.mode")}</AppText>
        <View style={styles.modeRow}>
          {(["identify", "play"] as GameMode[]).map((value) => {
            const active = mode === value;
            const text = modeText(value);
            return (
              <Pressable
                key={value}
                testID={`game-mode-${value}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={[
                  styles.modeCard,
                  {
                    backgroundColor: active ? colors.primaryLight : colors.surface,
                    borderColor: active ? colors.primary : "transparent",
                  },
                ]}
                onPress={() => onChange({ mode: value })}
              >
                <Ionicons
                  name={value === "identify" ? "eye-outline" : "hand-left-outline"}
                  size={22}
                  color={active ? colors.primary : colors.textSecondary}
                />
                <AppText style={[styles.modeTitle, { color: active ? colors.primary : colors.text }]}>
                  {text.title}
                </AppText>
                <AppText style={[styles.modeDesc, { color: colors.textSecondary }]}>{text.desc}</AppText>
              </Pressable>
            );
          })}
        </View>

        {/* Level */}
        <AppText style={[styles.label, { color: colors.textSecondary }]}>{t("game.difficulty")}</AppText>
        <View style={styles.levelRow}>
          {GAME_LEVELS.map((value) => {
            const active = level === value;
            return (
              <Pressable
                key={value}
                testID={`game-level-${value}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={[styles.levelPill, { backgroundColor: active ? colors.primary : colors.surface }]}
                onPress={() => onChange({ level: value })}
              >
                <AppText style={[styles.levelText, { color: active ? colors.background : colors.text }]}>Lv.{value}</AppText>
              </Pressable>
            );
          })}
        </View>
        <View style={[styles.levelInfo, { backgroundColor: colors.surface }]}>
          <AppText style={[styles.levelInfoText, { color: colors.text }]}>
            {t(`game.levels.${kind}${level}`)}
          </AppText>
        </View>

        {/* Best */}
        <View style={[styles.record, { backgroundColor: colors.surface }]}>
          <MaterialCommunityIcons name="trophy-outline" size={22} color={colors.yellow} />
          <View style={styles.recordText}>
            <AppText style={[styles.recordLabel, { color: colors.textSecondary }]}>{t("game.best")}</AppText>
            <AppText style={[styles.recordValue, { color: colors.text }]}>
              {record
                ? t("game.bestValue", { score: record.bestScore, total: ROUND_LENGTH, streak: record.bestStreak })
                : t("game.noRecord")}
            </AppText>
          </View>
        </View>

        <Pressable
          testID="game-start"
          accessibilityRole="button"
          style={({ pressed }) => [styles.start, { backgroundColor: colors.primary }, pressed && styles.pressed]}
          onPress={onStart}
        >
          <Ionicons name="play" size={18} color={colors.background} />
          <AppText style={[styles.startText, { color: colors.background }]}>{t("game.start")}</AppText>
        </Pressable>
        <AppText style={[styles.roundInfo, { color: colors.textSecondary }]}>
          {t("game.roundInfo", { count: ROUND_LENGTH })}
        </AppText>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  segment: {
    flexDirection: "row",
    borderRadius: 12,
    padding: 4,
  },
  segmentItem: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 9,
  },
  segmentText: {
    fontSize: 15,
    fontWeight: "700",
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 24,
    marginBottom: 10,
  },
  modeRow: {
    flexDirection: "row",
    gap: 10,
  },
  modeCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 2,
    padding: 14,
    gap: 6,
  },
  modeTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  modeDesc: {
    fontSize: 12,
    lineHeight: 17,
  },
  levelRow: {
    flexDirection: "row",
    gap: 8,
  },
  levelPill: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 10,
  },
  levelText: {
    fontSize: 14,
    fontWeight: "700",
  },
  levelInfo: {
    marginTop: 10,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  levelInfoText: {
    fontSize: 14,
    lineHeight: 20,
  },
  record: {
    marginTop: 24,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  recordText: {
    flex: 1,
  },
  recordLabel: {
    fontSize: 12,
  },
  recordValue: {
    fontSize: 15,
    fontWeight: "600",
    marginTop: 2,
  },
  start: {
    marginTop: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    paddingVertical: 16,
  },
  startText: {
    fontSize: 17,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.8,
  },
  roundInfo: {
    fontSize: 12,
    textAlign: "center",
    marginTop: 10,
  },
});
