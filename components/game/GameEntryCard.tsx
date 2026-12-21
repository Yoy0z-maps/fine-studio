import Ionicons from "@expo/vector-icons/Ionicons";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import AppText from "@/components/AppText";
import { useColors } from "@/contexts/ThemeContext";
import { GameKind } from "@/types/game";

interface GameEntryCardProps {
  kind: GameKind;
  title: string;
  description: string;
  onPress: () => void;
}

/** A library row that opens the chord or scale game on its own screen. */
export default function GameEntryCard({ kind, title, description, onPress }: GameEntryCardProps) {
  const colors = useColors();
  return (
    <Pressable
      testID={`game-entry-${kind}`}
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.surface, borderColor: pressed ? colors.primary : colors.border },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: colors.primaryLight }]}>
        <MaterialCommunityIcons
          name={kind === "chord" ? "guitar-pick" : "stairs-up"}
          size={24}
          color={colors.primary}
        />
      </View>
      <View style={styles.text}>
        <AppText style={[styles.title, { color: colors.text }]}>{title}</AppText>
        <AppText style={[styles.description, { color: colors.textSecondary }]} numberOfLines={2}>
          {description}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
  },
  description: {
    fontSize: 13,
    marginTop: 3,
  },
});
