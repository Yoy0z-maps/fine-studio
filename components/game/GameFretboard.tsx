import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import { useColors } from "@/contexts/ThemeContext";
import { FINGER_COLORS } from "@/types/chord";
import { NOTE_COLOR, ROOT_COLOR } from "@/types/scale";

export const BLUE_NOTE_COLOR = "#AB47BC";
export const CORRECT_COLOR = "#2ECC71";
export const PLAIN_NOTE_COLOR = "#78909C";
export const MISSED_COLOR = "#FFD601";

export type FretMarkerKind =
  | "finger" // a chord shape's finger, colored and numbered by finger
  | "root"
  | "note"
  | "blue"
  | "plain" // a scale note with no hint color
  | "user" // the player's tap
  | "correct"
  | "wrong"
  | "missed" // a note that should have been tapped
  | "extra"; // a tap that's in the scale but not the pattern

export interface FretMarker {
  /** 1 = high E (top row) ... 6 = low E (bottom row). */
  string: number;
  /** 0 = open string, drawn in the left gutter. */
  fret: number;
  kind: FretMarkerKind;
  finger?: number;
}

export interface FretBarre {
  fret: number;
  /** String numbers the barre spans (1-6, either order). */
  from: number;
  to: number;
}

interface GameFretboardProps {
  width: number;
  /** First fret shown (>= 1). */
  startFret: number;
  fretCount: number;
  markers: FretMarker[];
  /** Chord-style X / O marks beside the nut, by string number. */
  stringMarks?: Partial<Record<number, "x" | "o">>;
  barres?: FretBarre[];
  /** Taps on a fret, or on the gutter (fret 0). Makes the board interactive. */
  onPress?: (string: number, fret: number) => void;
}

const STRING_COUNT = 6;
const GUTTER = 38;
const RIGHT_PAD = 10;
const NUMBER_HEIGHT = 24;
const STRING_GAP = 34;
const BOARD_PAD = 15;
const BOARD_HEIGHT = BOARD_PAD * 2 + STRING_GAP * (STRING_COUNT - 1);
const SVG_HEIGHT = NUMBER_HEIGHT + BOARD_HEIGHT + 6;
const INLAYS = [3, 5, 7, 9, 15, 17, 19, 21];

export const FRETBOARD_HEIGHT = SVG_HEIGHT;

const stringY = (string: number) => NUMBER_HEIGHT + BOARD_PAD + (string - 1) * STRING_GAP;

export default function GameFretboard({
  width,
  startFret,
  fretCount,
  markers,
  stringMarks,
  barres,
  onPress,
}: GameFretboardProps) {
  const colors = useColors();
  const boardWidth = width - GUTTER - RIGHT_PAD;
  const fretWidth = boardWidth / fretCount;
  const radius = Math.min(14, fretWidth * 0.31, STRING_GAP * 0.42);
  const atNut = startFret === 1;
  const lastFret = startFret + fretCount - 1;

  const fretX = (fret: number) =>
    fret === 0 ? GUTTER / 2 - 2 : GUTTER + (fret - startFret + 0.5) * fretWidth;
  const visible = (fret: number) => fret === 0 || (fret >= startFret && fret <= lastFret);

  const markerFill = (marker: FretMarker): string | undefined => {
    switch (marker.kind) {
      case "finger":
        return (marker.finger && FINGER_COLORS[marker.finger]) || colors.primary;
      case "root":
        return ROOT_COLOR;
      case "note":
        return NOTE_COLOR;
      case "blue":
        return BLUE_NOTE_COLOR;
      case "plain":
        return PLAIN_NOTE_COLOR;
      case "user":
        return colors.primary;
      case "correct":
        return CORRECT_COLOR;
      case "wrong":
        return colors.red;
      case "extra":
        return PLAIN_NOTE_COLOR;
      default:
        return undefined;
    }
  };

  return (
    <View style={{ width, height: SVG_HEIGHT }}>
      <Svg width={width} height={SVG_HEIGHT}>
        <Defs>
          <LinearGradient id="wood" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#4A3424" />
            <Stop offset="0.5" stopColor="#3B2A1D" />
            <Stop offset="1" stopColor="#2E2117" />
          </LinearGradient>
        </Defs>

        {/* Fret numbers */}
        {Array.from({ length: fretCount }, (_, i) => {
          const fret = startFret + i;
          const marked = INLAYS.includes(fret) || fret === 12;
          return (
            <SvgText
              key={`num-${fret}`}
              x={fretX(fret)}
              y={16}
              fontSize={12}
              fontWeight={marked ? "700" : "500"}
              fill={marked ? colors.text : colors.textSecondary}
              textAnchor="middle"
            >
              {fret}
            </SvgText>
          );
        })}

        {/* Board */}
        <Rect
          x={GUTTER}
          y={NUMBER_HEIGHT}
          width={boardWidth}
          height={BOARD_HEIGHT}
          rx={atNut ? 2 : 6}
          fill="url(#wood)"
        />

        {/* Inlays */}
        {Array.from({ length: fretCount }, (_, i) => {
          const fret = startFret + i;
          const x = fretX(fret);
          const middle = NUMBER_HEIGHT + BOARD_HEIGHT / 2;
          if (fret === 12 || fret === 24) {
            return (
              <G key={`inlay-${fret}`}>
                <Circle cx={x} cy={stringY(2) + STRING_GAP / 2} r={5} fill="#D9CBB4" opacity={0.35} />
                <Circle cx={x} cy={stringY(4) + STRING_GAP / 2} r={5} fill="#D9CBB4" opacity={0.35} />
              </G>
            );
          }
          if (!INLAYS.includes(fret)) return null;
          return <Circle key={`inlay-${fret}`} cx={x} cy={middle} r={5.5} fill="#D9CBB4" opacity={0.35} />;
        })}

        {/* Frets (the nut when the window starts at fret 1) */}
        {Array.from({ length: fretCount + 1 }, (_, i) => {
          const x = GUTTER + i * fretWidth;
          const isNut = i === 0 && atNut;
          return (
            <Line
              key={`fret-${i}`}
              x1={x}
              y1={NUMBER_HEIGHT}
              x2={x}
              y2={NUMBER_HEIGHT + BOARD_HEIGHT}
              stroke={isNut ? "#EDE3D1" : "#A7A7A7"}
              strokeWidth={isNut ? 7 : 2.5}
            />
          );
        })}

        {/* Strings: high E on top */}
        {Array.from({ length: STRING_COUNT }, (_, i) => (
          <Line
            key={`string-${i}`}
            x1={GUTTER}
            y1={stringY(i + 1)}
            x2={GUTTER + boardWidth}
            y2={stringY(i + 1)}
            stroke="#D8D8D8"
            strokeWidth={0.9 + i * 0.45}
            opacity={0.9}
          />
        ))}

        {/* X / O beside the nut */}
        {Object.entries(stringMarks ?? {}).map(([key, mark]) => {
          const string = Number(key);
          const y = stringY(string);
          if (mark === "x") {
            const s = 5;
            const x = GUTTER / 2 - 2;
            return (
              <G key={`mark-${string}`} opacity={0.75}>
                <Line x1={x - s} y1={y - s} x2={x + s} y2={y + s} stroke={colors.red} strokeWidth={2.2} strokeLinecap="round" />
                <Line x1={x - s} y1={y + s} x2={x + s} y2={y - s} stroke={colors.red} strokeWidth={2.2} strokeLinecap="round" />
              </G>
            );
          }
          return (
            <Circle
              key={`mark-${string}`}
              cx={GUTTER / 2 - 2}
              cy={y}
              r={7.5}
              fill="none"
              stroke={colors.text}
              strokeWidth={2}
            />
          );
        })}

        {/* Barres */}
        {(barres ?? []).map((barre, i) => {
          if (!visible(barre.fret) || barre.fret === 0) return null;
          const top = stringY(Math.min(barre.from, barre.to));
          const bottom = stringY(Math.max(barre.from, barre.to));
          return (
            <Rect
              key={`barre-${i}`}
              x={fretX(barre.fret) - radius}
              y={top - radius}
              width={radius * 2}
              height={bottom - top + radius * 2}
              rx={radius}
              fill={FINGER_COLORS[1]}
              opacity={0.45}
            />
          );
        })}

        {/* Notes */}
        {markers.map((marker) => {
          if (!visible(marker.fret)) return null;
          const x = fretX(marker.fret);
          const y = stringY(marker.string);
          const key = `${marker.kind}-${marker.string}-${marker.fret}`;
          if (marker.kind === "missed") {
            return (
              <Circle
                key={key}
                cx={x}
                cy={y}
                r={radius - 1}
                fill="rgba(0,0,0,0.25)"
                stroke={MISSED_COLOR}
                strokeWidth={2.5}
                strokeDasharray="4,3"
              />
            );
          }
          const r = marker.kind === "extra" ? radius * 0.72 : radius;
          return (
            <G key={key}>
              <Circle cx={x} cy={y} r={r} fill={markerFill(marker)} stroke="#fff" strokeWidth={1.6} />
              {marker.kind === "finger" && marker.finger ? (
                <SvgText
                  x={x}
                  y={y + radius * 0.38}
                  fontSize={radius * 1.05}
                  fontWeight="700"
                  fill="#fff"
                  textAnchor="middle"
                >
                  {marker.finger}
                </SvgText>
              ) : null}
              {marker.kind === "wrong" ? (
                <G>
                  <Line x1={x - r * 0.4} y1={y - r * 0.4} x2={x + r * 0.4} y2={y + r * 0.4} stroke="#fff" strokeWidth={2.2} strokeLinecap="round" />
                  <Line x1={x - r * 0.4} y1={y + r * 0.4} x2={x + r * 0.4} y2={y - r * 0.4} stroke="#fff" strokeWidth={2.2} strokeLinecap="round" />
                </G>
              ) : null}
            </G>
          );
        })}
      </Svg>

      {/* Touch grid: a cell per string and fret, plus the gutter for open strings */}
      {onPress && (
        <View style={[StyleSheet.absoluteFill, { top: NUMBER_HEIGHT + BOARD_PAD - STRING_GAP / 2 }]}>
          {Array.from({ length: STRING_COUNT }, (_, row) => {
            const string = row + 1;
            return (
              <View key={string} style={styles.row}>
                <Pressable
                  testID={`fret-${string}-0`}
                  accessibilityRole="button"
                  accessibilityLabel={`${string}-0`}
                  style={({ pressed }) => [
                    styles.cell,
                    { width: GUTTER },
                    pressed && { backgroundColor: colors.primary + "33" },
                  ]}
                  onPress={() => onPress(string, 0)}
                />
                {Array.from({ length: fretCount }, (_, i) => {
                  const fret = startFret + i;
                  return (
                    <Pressable
                      key={fret}
                      testID={`fret-${string}-${fret}`}
                      accessibilityRole="button"
                      accessibilityLabel={`${string}-${fret}`}
                      style={({ pressed }) => [
                        styles.cell,
                        { width: fretWidth },
                        pressed && { backgroundColor: colors.primary + "33" },
                      ]}
                      onPress={() => onPress(string, fret)}
                    />
                  );
                })}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    height: STRING_GAP,
  },
  cell: {
    height: STRING_GAP,
    borderRadius: 6,
  },
});
