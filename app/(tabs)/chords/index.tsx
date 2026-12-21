import React, { useState, useMemo, useCallback } from "react";
import {
  View,
  TextInput,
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
import ChordListSection from "@/components/ChordListSection";
import ChordName from "@/components/ChordName";
import ScaleListSection from "@/components/ScaleListSection";
import GameEntryCard from "@/components/game/GameEntryCard";
import { useColors } from "@/contexts/ThemeContext";
import { useChordStorage, StoredChord } from "@/hooks/useChordStorage";
import { useScaleStorage } from "@/hooks/useScaleStorage";
import { SCALE_LIST } from "@/assets/data/scales/SCALE_FILES_MAP";
import { searchChords } from "@/utils/chords/chordData";
import { chordNames } from "@/utils/chords/chordNaming";
import { ChordItem } from "@/types/chord";
import { GameKind } from "@/types/game";
import { ScaleItem, StoredScale } from "@/types/scale";

export default function ChordsScreen() {
  const { t } = useTranslation("common");
  const colors = useColors();
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState("");

  const { recentChords, favoriteChords, reload: reloadChords } = useChordStorage();
  const { recentScales, favoriteScales, reload: reloadScales } = useScaleStorage();

  // 화면이 포커스될 때마다 데이터 다시 로드
  useFocusEffect(
    useCallback(() => {
      reloadChords();
      reloadScales();
    }, [reloadChords, reloadScales])
  );

  // 검색 결과 - 코드 파일을 로드하지 않고 이름 인덱스에서 찾아 가까운 것부터 보여준다
  // (Gb7과 F#7, Cmaj7과 CM7처럼 다른 표기로도 찾는다)
  const searchResults = useMemo(() => searchChords(searchQuery, 20), [searchQuery]);

  const handleChordSelect = (chord: StoredChord | ChordItem) => {
    Keyboard.dismiss();
    router.push({
      pathname: "/chords/[codeId]",
      params: {
        codeId: `${chord.root}_${chord.suffix}`,
        root: chord.root,
        suffix: chord.suffix,
      },
    });
  };

  const handleScaleSelect = (scale: StoredScale | ScaleItem) => {
    Keyboard.dismiss();
    router.push({
      pathname: "/chords/scale/[scaleId]",
      params: {
        scaleId: scale.id,
      },
    });
  };

  const openGame = (type: GameKind) => {
    Keyboard.dismiss();
    router.push({ pathname: "/game", params: { type } });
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
        {/* 검색바 */}
        <View style={styles.searchContainer}>
          <TextInput
            style={[
              styles.searchInput,
              {
                backgroundColor: colors.surface,
                color: colors.text,
              },
            ]}
            placeholder={t("chords.searchPlaceholder")}
            placeholderTextColor={colors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        {/* 검색 결과 */}
        {searchQuery.trim() && (
          <View style={styles.section}>
            <AppText style={[styles.sectionTitle, { color: colors.text }]}>
              {t("chords.searchResults", { count: searchResults.length })}
            </AppText>
            {searchResults.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.horizontalList}
              >
                {searchResults.map((chord) => (
                  <Pressable
                    key={`${chord.root}-${chord.suffix}`}
                    style={({ pressed }) => [
                      styles.chordItem,
                      { backgroundColor: colors.surface },
                      pressed && { backgroundColor: colors.primary },
                    ]}
                    onPress={() => handleChordSelect(chord)}
                  >
                    <ChordName
                      names={chordNames(chord.root, chord.suffix)}
                      style={[styles.chordText, { color: colors.text }]}
                    />
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <View
                style={[
                  styles.emptyContainer,
                  { backgroundColor: colors.surface },
                ]}
              >
                <AppText
                  style={[styles.emptyText, { color: colors.textSecondary }]}
                >
                  {t("chords.noResults")}
                </AppText>
                <AppText
                  style={[styles.emptyHint, { color: colors.textSecondary }]}
                >
                  {t("chords.checkCase")}
                </AppText>
              </View>
            )}
          </View>
        )}

        {/* 게임 - 별도 화면에서 진행 */}
        <View style={styles.section}>
          <AppText style={[styles.sectionTitle, { color: colors.text }]}>
            {t("game.title")}
          </AppText>
          <View style={styles.gameCards}>
            <GameEntryCard
              kind="chord"
              title={t("game.chordGame")}
              description={t("game.chordGameDesc")}
              onPress={() => openGame("chord")}
            />
            <GameEntryCard
              kind="scale"
              title={t("game.scaleGame")}
              description={t("game.scaleGameDesc")}
              onPress={() => openGame("scale")}
            />
          </View>
        </View>

        {/* 코드 즐겨찾기 */}
        <ChordListSection
          title={t("chords.favorites")}
          chords={favoriteChords}
          emptyText={t("chords.noFavorites")}
          emptyHint={t("chords.addFavoriteHint")}
          onChordSelect={handleChordSelect}
        />

        {/* 최근 검색 코드 */}
        <ChordListSection
          title={t("chords.recentChords")}
          chords={recentChords}
          emptyText={t("chords.noRecentChords")}
          emptyHint={t("chords.recentHint")}
          onChordSelect={handleChordSelect}
        />

        {/* 스케일 타입 목록 */}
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

        {/* 스케일 즐겨찾기 */}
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
  searchContainer: {
    marginBottom: 24,
  },
  searchInput: {
    height: 48,
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 16,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 12,
  },
  horizontalList: {
    flexDirection: "row",
  },
  chordItem: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 8,
    marginRight: 10,
  },
  chordText: {
    fontSize: 14,
    fontWeight: "500",
  },
  emptyContainer: {
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 14,
  },
  emptyHint: {
    fontSize: 12,
    marginTop: 8,
    opacity: 0.7,
    textAlign: "center",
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
  gameCards: {
    gap: 10,
  },
});
