import React from "react";
import { StyleProp, Text, TextStyle } from "react-native";
import AppText from "@/components/AppText";
import { useColors } from "@/contexts/ThemeContext";
import { DUAL_NAME_SEPARATOR } from "@/utils/music/noteNames";

interface ChordNameProps {
  /** One name, or two on the enharmonic boundary ("F#7", "Gb7"). */
  names: readonly string[];
  style?: StyleProp<TextStyle>;
  /** Style of the second name; defaults to the first's. */
  altStyle?: StyleProp<TextStyle>;
  numberOfLines?: number;
  adjustsFontSizeToFit?: boolean;
}

/**
 * A chord, note or scale name - both spellings on the enharmonic boundary, "F#7 / Gb7", with the
 * separator dimmed so it doesn't read as a slash chord's bass.
 */
export default function ChordName({
  names,
  style,
  altStyle,
  numberOfLines,
  adjustsFontSizeToFit,
}: ChordNameProps) {
  const colors = useColors();
  return (
    <AppText style={style} numberOfLines={numberOfLines} adjustsFontSizeToFit={adjustsFontSizeToFit}>
      {names[0]}
      {names.slice(1).map((name) => (
        <Text key={name}>
          <Text style={{ color: colors.textSecondary }}>{DUAL_NAME_SEPARATOR}</Text>
          <Text style={altStyle}>{name}</Text>
        </Text>
      ))}
    </AppText>
  );
}
