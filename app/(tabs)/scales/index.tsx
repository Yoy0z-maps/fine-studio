import React, { useCallback } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  Pressable,
  Keyboard,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import AppText from "@/components/AppText";
import ScaleListSection from "@/components/ScaleListSection";
import GameEntryCard from "@/components/game/GameEntryCard";
import { useColors } from "@/contexts/ThemeContext";
import { useScaleStorage } from "@/hooks/useScaleStorage";
import { SCALE_LIST } from "@/assets/data/scales/SCALE_FILES_MAP";
import { ScaleItem, StoredScale } from "@/types/scale";

export default function ScalesScreen() {
  const { t } = useTranslation("common");
  const colors = useColors();
  const router = useRouter();

  const { recentScales, favoriteScales, reload } = useScaleStorage();

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  const handleScaleSelect = (scale: StoredScale | ScaleItem) => {
    Keyboard.dismiss();
    router.push({
      pathname: "/scales/[scaleId]",
      params: {
        scaleId: scale.id,
      },
    });
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={["top"]}
    >
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* 스케일 목록 */}
        <View style={styles.section}>
          <AppText style={[styles.sectionTitle, { color: colors.text }]}>
            {t("scales.types.title")}
          </AppText>
          <View style={styles.scaleGrid}>
            {SCALE_LIST.map((scale) => (
              <Pressable
                key={scale.id}
                style={({ pressed }) => [
                  styles.scaleCard,
                  { backgroundColor: colors.surface },
                  pressed && { backgroundColor: colors.primary },
                ]}
                onPress={() => handleScaleSelect(scale)}
              >
                <AppText style={[styles.scaleText, { color: colors.text }]}>
                  {scale.name}
                </AppText>
              </Pressable>
            ))}
          </View>
        </View>

        {/* 즐겨찾기 */}
        <ScaleListSection
          title={t("scales.favorites")}
          scales={favoriteScales}
          emptyText={t("scales.noFavorites")}
          emptyHint={t("scales.addFavoriteHint")}
          onScaleSelect={handleScaleSelect}
        />

        {/* 최근 본 스케일 */}
        <ScaleListSection
          title={t("scales.recent")}
          scales={recentScales}
          emptyText={t("scales.noRecent")}
          emptyHint={t("scales.recentHint")}
          onScaleSelect={handleScaleSelect}
        />

        {/* 스케일 게임 - 별도 화면에서 진행 */}
        <View style={styles.section}>
          <AppText style={[styles.sectionTitle, { color: colors.text }]}>
            {t("scaleGame.title")}
          </AppText>
          <GameEntryCard
            kind="scale"
            title={t("game.scaleGame")}
            description={t("game.scaleGameDesc")}
            onPress={() => router.push({ pathname: "/game", params: { type: "scale" } })}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 12,
  },
  scaleGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  scaleCard: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 8,
    minWidth: "47%",
    alignItems: "center",
  },
  scaleText: {
    fontSize: 14,
    fontWeight: "500",
  },
});
