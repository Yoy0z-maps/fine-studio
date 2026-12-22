import { memo, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, Path, RadialGradient, Stop } from "react-native-svg";

// How brightly the gauge stays lit while the note is held IN TUNE, after the flash.
const HELD_GLOW = 0.55;
const RIPPLE_MS = 750;
const SECOND_RIPPLE_DELAY_MS = 140;

type Props = {
  locked: boolean;
  /** Width of the gauge; its hub sits at (size / 2, size / 2). */
  size: number;
  radius: number;
  /** The gauge's full arc. */
  arcPath: string;
  scale: number;
  color: string;
};

/**
 * Lights up the tuner gauge when a note comes IN TUNE: a flash with ripples from the top of the
 * gauge, settling into a soft glow for as long as the note stays in tune.
 */
function InTuneGlow({ locked, size, radius, arcPath, scale, color }: Props) {
  const glow = useSharedValue(0);
  const ripple1 = useSharedValue(1);
  const ripple2 = useSharedValue(1);

  useEffect(() => {
    if (!locked) {
      // Ripples already under way finish on their own.
      glow.value = withTiming(0, { duration: 250 });
      return;
    }
    glow.value = withSequence(
      withTiming(1, { duration: 90 }),
      withTiming(HELD_GLOW, { duration: 700, easing: Easing.out(Easing.quad) })
    );
    const expand = { duration: RIPPLE_MS, easing: Easing.out(Easing.cubic) };
    ripple1.value = 0;
    ripple1.value = withTiming(1, expand);
    ripple2.value = 0;
    ripple2.value = withDelay(SECOND_RIPPLE_DELAY_MS, withTiming(1, expand));
  }, [locked, glow, ripple1, ripple2]);

  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));
  const ripple1Style = useAnimatedStyle(() => ({
    opacity: 1 - ripple1.value ** 3,
    transform: [{ scale: 0.15 + 0.85 * ripple1.value }],
  }));
  const ripple2Style = useAnimatedStyle(() => ({
    // Hidden until its delay is over
    opacity: ripple2.value === 0 ? 0 : 0.7 * (1 - ripple2.value ** 3),
    transform: [{ scale: 0.15 + 0.85 * ripple2.value }],
  }));

  const center = size / 2;
  const rippleSize = 112 * scale;
  // Centered on the dot that marks IN TUNE at the top of the arc
  const rippleFrame = {
    left: center - rippleSize / 2,
    top: center - radius + 4 * scale - rippleSize / 2,
    width: rippleSize,
    height: rippleSize,
    borderRadius: rippleSize / 2,
    borderWidth: 3 * scale,
    borderColor: color,
  };

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, glowStyle]}>
        <Svg width={size} height={center + 40}>
          <Defs>
            <RadialGradient
              id="inTuneGlow"
              gradientUnits="userSpaceOnUse"
              cx={center}
              cy={center}
              r={radius}
            >
              <Stop offset="0" stopColor={color} stopOpacity={0} />
              <Stop offset="0.45" stopColor={color} stopOpacity={0.06} />
              <Stop offset="1" stopColor={color} stopOpacity={0.45} />
            </RadialGradient>
          </Defs>
          <Path d={`${arcPath} Z`} fill="url(#inTuneGlow)" />
          <Path
            d={arcPath}
            stroke={color}
            strokeOpacity={0.3}
            strokeWidth={18 * scale}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d={arcPath}
            stroke={color}
            strokeWidth={8 * scale}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.ripple, rippleFrame, ripple1Style]} />
      <Animated.View style={[styles.ripple, rippleFrame, ripple2Style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  ripple: {
    position: "absolute",
  },
});

// The screen re-renders with every pitch reading; this only has to when the lock changes.
export default memo(InTuneGlow);
