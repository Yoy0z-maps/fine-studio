import AppText from "@/components/AppText";
import InTuneGlow from "@/components/tuner/InTuneGlow";
import InstrumentRoller, { ROLLER_HEIGHT, ROLLER_WIDTH } from "@/components/tuner/InstrumentRoller";
import { useColors } from "@/contexts/ThemeContext";
import { useMicrophonePermission } from "@/hooks/useMicrophonePermission";
import { useDeviceScale } from "@/hooks/useDeviceScale";
import { useTunerSettings } from "@/hooks/useTunerSettings";
import { maybeRequestStoreReview } from "@/services/appReview";
import { INSTRUMENTS, InstrumentId } from "@/utils/audio/instruments";
import { noteSpellings, pitchClassOf } from "@/utils/music/noteNames";
import {
  LOCK_ENTER_CENTS,
  SILENCE_THRESHOLD,
  TunerEngine,
  TunerMode,
  TunerReading,
} from "@/utils/audio/tuner";
import { useFocusEffect } from "@react-navigation/native";
import ExpoPcmStream, { type PitchEvent } from "expo-pcm-stream";
import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  AppState,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  Dimensions,
  Platform,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Path, Circle, Line, Text as SvgText } from "react-native-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import ScreenBannerAd from "@/components/ads/ScreenBannerAd";

type Info = Omit<TunerReading, "targetHz">;

// ===== DSP params (detection itself runs natively in expo-pcm-stream) =====
const HOP = 1024;
const MAX_CENTS_UI = 50;
const NUMBER_INTERVAL_MS = 80;
// A stream that failed to start or stopped on its own is retried after this long, doubling with
// each failure in a row up to RETRY_MAX_MS.
const RETRY_MS = 1000;
const RETRY_MAX_MS = 5000;

// The needle sweeps +-45 degrees for +-50 cents, magnified around the center: the last few
// cents are what tuning is about, and on a linear scale 1 cent is under a degree.
const GAUGE_EXPONENT = 0.6; // 1 cent -> 4.3 deg, 3 cents -> 8.3 deg, 10 -> 17 deg, 50 -> 45 deg
const GAUGE_TICKS = [-50, -40, -30, -20, -10, -5, 0, 5, 10, 20, 30, 40, 50];
const NEEDLE_SPRING = { damping: 26, stiffness: 220, overshootClamping: true };

const SCREEN_WIDTH = Dimensions.get("window").width;
const BASE_GAUGE_SIZE = Math.min(SCREEN_WIDTH - 48, 320);

const EMPTY_INFO: Info = { locked: false };

const centsToAngle = (cents: number) => {
  const clamped = Math.max(-MAX_CENTS_UI, Math.min(MAX_CENTS_UI, cents));
  return Math.sign(clamped) * 45 * Math.pow(Math.abs(clamped) / MAX_CENTS_UI, GAUGE_EXPONENT);
};

// What the screen shows: Hz to 0.01 below 100 Hz (0.1 Hz is ~2-4 cents down there) and to 0.1
// above, cents to 0.1. Comparing these (rather than the raw readings) lets a held note or
// silence skip re-rendering entirely.
const roundHz = (hz: number) => (hz < 100 ? Math.round(hz * 100) / 100 : Math.round(hz * 10) / 10);
const formatHz = (hz: number) => hz.toFixed(hz < 100 ? 2 : 1);
const formatCents = (cents: number) => {
  const text = Math.abs(cents) < 100 ? cents.toFixed(1) : cents.toFixed(0);
  return cents > 0 ? `+${text}` : text;
};

const toDisplayInfo = (info: TunerReading): Info => ({
  hz: info.hz != null ? roundHz(info.hz) : undefined,
  note: info.note,
  octave: info.octave,
  cents: info.cents != null ? Math.round(info.cents * 10) / 10 : undefined,
  stringNumber: info.stringNumber,
  locked: info.locked,
});

const sameDisplayInfo = (a: Info, b: Info) =>
  a.hz === b.hz &&
  a.note === b.note &&
  a.octave === b.octave &&
  a.cents === b.cents &&
  a.locked === b.locked &&
  a.stringNumber === b.stringNumber;

const polarToCartesian = (cx: number, cy: number, r: number, angle: number) => {
  const rad = ((angle - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
};

// Generate arc path for gauge
const createArcPath = (
  gaugeSize: number,
  startAngle: number,
  endAngle: number,
  radius: number
) => {
  const cx = gaugeSize / 2;
  const cy = gaugeSize / 2;
  const start = polarToCartesian(cx, cy, radius, endAngle);
  const end = polarToCartesian(cx, cy, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
};

export default function TunerScreen() {
  const { t } = useTranslation();
  const colors = useColors();
  const { scale, width: windowWidth } = useDeviceScale();
  const { status, isLoading, isBlocked, checkPermission, requestPermission, openSettings } =
    useMicrophonePermission();
  // iOS asks for the permission itself when the stream starts; Android needs it granted first.
  const needsPermission = Platform.OS === "android" ? status !== "granted" : isBlocked;

  const { settings, isLoaded: settingsLoaded, updateSettings } = useTunerSettings();
  const instrument = INSTRUMENTS[settings.instrument];
  const mode = settings.mode;
  // A string tapped to tune it regardless of what's detected (null: automatic).
  const [pinnedString, setPinnedString] = useState<number | null>(null);

  // 스케일된 사이즈
  const sizes = useMemo(() => {
    const gaugeSize = BASE_GAUGE_SIZE * scale;
    return {
      gaugeSize,
      gaugeRadius: gaugeSize / 2 - 20 * scale,
      noteSize: 72 * scale,
      octaveSize: 32 * scale,
      altNoteSize: 18 * scale,
      centsSize: 32 * scale,
      hzSize: 16 * scale,
      stringWidth: 44 * scale,
      stringHeight: 56 * scale,
      stringGap: 12 * scale,
      needleHeight: (gaugeSize / 2 - 20 * scale) - 20,
    };
  }, [scale]);

  const contentWidth = windowWidth - 48; // inside the screen's 24 pt side padding
  const stringCount = instrument.strings.length;
  const stringWidth = Math.min(
    sizes.stringWidth,
    (contentWidth - sizes.stringGap * (stringCount - 1)) / stringCount
  );

  // The instrument wheel sits right of the note, under the gauge's SHARP label (at
  // gaugeRadius - 10 from the center), its middle level with the middle of the note.
  const rollerWidth = ROLLER_WIDTH * scale;
  const rollerLeft = Math.min(
    contentWidth / 2 + sizes.gaugeRadius - 10 * scale - rollerWidth / 2,
    contentWidth + 16 - rollerWidth
  );
  const rollerTop = 8 + sizes.noteSize * 0.6 - (ROLLER_HEIGHT * scale) / 2;

  // Animation values
  const needleRotation = useSharedValue(0);
  const noteScale = useSharedValue(1);
  const badgeScale = useSharedValue(1);

  // ===== Detection state =====
  const engineRef = useRef<TunerEngine | null>(null);
  if (engineRef.current == null) engineRef.current = new TunerEngine(instrument, mode);
  const rangeRef = useRef(instrument.stringRange);
  const windowSizeRef = useRef(instrument.windowSize);
  // Set while the tuner screen is focused: restarts a running stream with the current options.
  const restartStreamRef = useRef<(() => void) | null>(null);
  // Strings mode: the strings brought IN TUNE since the tuner came on screen or the instrument
  // changed. Once that's every string, the tuning is done.
  const tuningProgressRef = useRef({ tuned: new Set<number>(), total: instrument.strings.length });

  // ===== Performance refs =====
  const lastUiUpdateRef = useRef(-Infinity);
  const shownInfoRef = useRef<Info>(EMPTY_INFO);
  const needleAngleRef = useRef(0);

  const [info, setInfo] = useState<Info>(EMPTY_INFO);
  // The note as the rest of the app names it: Eb, Ab, Bb, and both names for C# / Db and F# / Gb.
  const noteNames = info.note ? noteSpellings(pitchClassOf(info.note)) : null;

  const setNeedle = useCallback(
    (cents: number) => {
      const angle = centsToAngle(cents);
      if (Math.abs(angle - needleAngleRef.current) < 0.05) return;
      needleAngleRef.current = angle;
      // Animated on the UI thread
      needleRotation.value = withSpring(angle, NEEDLE_SPRING);
    },
    [needleRotation]
  );

  const resetDisplay = useCallback(() => {
    shownInfoRef.current = EMPTY_INFO;
    setInfo(EMPTY_INFO);
    setNeedle(0);
  }, [setNeedle]);

  // Instrument or mode changed: retarget detection. The range switches in place; a different
  // analysis window restarts the running stream.
  useEffect(() => {
    engineRef.current!.configure(instrument, mode);
    tuningProgressRef.current = { tuned: new Set(), total: instrument.strings.length };
    setPinnedString(null);
    const range = mode === "strings" ? instrument.stringRange : instrument.chromaticRange;
    rangeRef.current = range;
    ExpoPcmStream.setFrequencyRange(range.minFrequency, range.maxFrequency);
    if (instrument.windowSize !== windowSizeRef.current) {
      windowSizeRef.current = instrument.windowSize;
      restartStreamRef.current?.();
    }
    resetDisplay();
  }, [instrument, mode, resetDisplay]);

  // Locked state animation (the needle is driven directly from the pitch events)
  useEffect(() => {
    if (info.locked) {
      noteScale.value = withSpring(1.1, { damping: 10 });
      badgeScale.value = 0.6;
      badgeScale.value = withSpring(1, { damping: 18, stiffness: 260, mass: 1 });
    } else {
      noteScale.value = withSpring(1, { damping: 10 });
    }
  }, [info.locked, noteScale, badgeScale]);

  useFocusEffect(
    useCallback(() => {
      // Android에서 권한이 없으면 시작하지 않음 (iOS는 시작 시 네이티브가 직접 요청)
      // Also wait for the saved instrument, so a bass doesn't start on the guitar's window.
      if (needsPermission || !settingsLoaded) {
        return;
      }
      tuningProgressRef.current.tuned.clear();

      const updateDisplay = (reading: TunerReading, now: number) => {
        setNeedle(reading.cents ?? 0);
        const shown = shownInfoRef.current;
        // Always show a change of target, loss of signal or lock immediately.
        if (
          now - lastUiUpdateRef.current < NUMBER_INTERVAL_MS &&
          shown.locked === reading.locked &&
          shown.stringNumber === reading.stringNumber &&
          shown.note === reading.note &&
          shown.octave === reading.octave
        ) return;
        lastUiUpdateRef.current = now;
        const next = toDisplayInfo(reading);
        if (!sameDisplayInfo(next, shown)) {
          shownInfoRef.current = next;
          setInfo(next);
        }
      };

      // Every string has been IN TUNE: a finished tuning, the moment a store review may be asked
      // for. Counted here rather than from the shown info, which still holds the previous
      // instrument's string for a render after a switch.
      const noteTunedString = (stringNumber: number) => {
        const progress = tuningProgressRef.current;
        if (progress.tuned.has(stringNumber)) return;
        progress.tuned.add(stringNumber);
        if (progress.tuned.size === progress.total) void maybeRequestStoreReview();
      };

      const processPitch = (event: PitchEvent) => {
        const now = performance.now();
        const reading = engineRef.current!.process(event, now);
        if (reading.locked && reading.stringNumber != null) noteTunedString(reading.stringNumber);
        updateDisplay(reading, now);
      };

      // running: the stream was started and stop() hasn't released it. A start that fails, or a
      // stream that stops on its own (e.g. it couldn't come back after an interruption), stays
      // running and is retried for as long as the tuner is on screen; stop() still has to release
      // what the native side holds on to (the iOS audio session, Android's recorder).
      let running = false;
      let startId = 0; // the latest start(), so an earlier one's late result is ignored
      let failures = 0;
      let retryTimer: ReturnType<typeof setTimeout> | null = null;

      const launch = () => {
        const id = ++startId;
        ExpoPcmStream.start({
          windowSize: windowSizeRef.current,
          hopSize: HOP,
          silenceThreshold: SILENCE_THRESHOLD,
          ...rangeRef.current,
        }).then(
          () => {
            if (id === startId) failures = 0;
          },
          (error) => {
            if (id !== startId || !running) return;
            if (error?.code === "ERR_MIC_PERMISSION") {
              running = false;
              checkPermission(); // shows the permission screen once it reports "blocked"
            } else {
              console.warn("Failed to start the tuner:", error);
              retryLater();
            }
          }
        );
      };
      const start = () => {
        if (running) return;
        running = true;
        launch();
      };
      const retryLater = () => {
        if (retryTimer != null) return;
        const delay = Math.min(RETRY_MAX_MS, RETRY_MS * 2 ** failures);
        failures += 1;
        retryTimer = setTimeout(() => {
          retryTimer = null;
          if (running) launch();
        }, delay);
      };
      const stop = () => {
        if (retryTimer != null) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
        if (!running) return;
        running = false;
        startId += 1;
        ExpoPcmStream.stop().catch(() => {});
        engineRef.current!.reset();
        resetDisplay();
      };

      const pitchSub = ExpoPcmStream.addListener("onPitch", processPitch);
      const errorSub = ExpoPcmStream.addListener("onPitchStreamError", (error) => {
        if (!running) return;
        console.warn("Tuner audio stopped:", error.message);
        engineRef.current!.reset();
        resetDisplay();
        retryLater();
      });
      // Straight into a new start(), without a stop() first: on iOS that would hand the audio
      // session back in between, letting other apps' audio resume for a moment.
      restartStreamRef.current = () => {
        if (running) launch();
      };

      if (AppState.currentState !== "background") {
        start();
      }
      // Release the mic while the app is in the background: iOS would suspend it anyway, and
      // Android would keep recording (silence) and analyzing it, draining the battery.
      const appStateSub = AppState.addEventListener("change", (state) => {
        if (state === "active") start();
        else if (state === "background") stop();
      });

      return () => {
        restartStreamRef.current = null;
        appStateSub.remove();
        pitchSub.remove();
        errorSub.remove();
        stop();
      };
    }, [needsPermission, settingsLoaded, checkPermission, setNeedle, resetDisplay]),
  );

  // Stable, so the (memoized) instrument wheel doesn't re-render with every pitch reading.
  const selectInstrument = useCallback(
    (id: InstrumentId) => {
      if (id !== settings.instrument) updateSettings({ instrument: id });
    },
    [settings.instrument, updateSettings]
  );

  const selectMode = (next: TunerMode) => {
    if (next !== mode) updateSettings({ mode: next });
  };

  const pinString = (stringNumber: number | null) => {
    setPinnedString(stringNumber);
    engineRef.current!.pinString(stringNumber);
    resetDisplay();
  };

  const noteAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: noteScale.value }],
  }));

  const badgeAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: badgeScale.value }],
  }));

  const needleAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${needleRotation.value}deg` }],
  }));

  const gaugeArcPath = useMemo(
    () => createArcPath(sizes.gaugeSize, -90, 90, sizes.gaugeRadius),
    [sizes]
  );

  // Static part of the gauge, so pitch updates only re-render what actually changes.
  const gaugeBackground = useMemo(
    () => (
      <>
        {/* Background arc */}
        <Path
          d={gaugeArcPath}
          stroke={colors.surface}
          strokeWidth={8 * scale}
          fill="none"
          strokeLinecap="round"
        />

        {/* IN TUNE zone */}
        <Path
          d={createArcPath(
            sizes.gaugeSize,
            centsToAngle(-LOCK_ENTER_CENTS),
            centsToAngle(LOCK_ENTER_CENTS),
            sizes.gaugeRadius
          )}
          stroke={colors.primary}
          strokeOpacity={0.45}
          strokeWidth={8 * scale}
          fill="none"
        />

        {/* Tick marks at true cent values, placed on the magnified scale */}
        {GAUGE_TICKS.map((cents) => {
          const angle = centsToAngle(cents);
          const isCenter = cents === 0;
          const isMajor = cents % 50 === 0 || Math.abs(cents) === 10;
          const length = isCenter ? 20 : isMajor ? 14 : 10;
          const innerR = sizes.gaugeRadius - length * scale;
          const outerR = sizes.gaugeRadius - 4 * scale;
          const cx = sizes.gaugeSize / 2;
          const cy = sizes.gaugeSize / 2;
          const start = polarToCartesian(cx, cy, innerR, angle);
          const end = polarToCartesian(cx, cy, outerR, angle);
          return (
            <Line
              key={cents}
              x1={start.x}
              y1={start.y}
              x2={end.x}
              y2={end.y}
              stroke={isCenter ? colors.primary : colors.textSecondary}
              strokeWidth={isCenter ? 3 * scale : isMajor ? 2 * scale : 1.5 * scale}
            />
          );
        })}
      </>
    ),
    [sizes, gaugeArcPath, scale, colors.surface, colors.primary, colors.textSecondary]
  );

  const gaugeColor = info.locked ? colors.primary : "#fff";
  const centsValue = info.cents ?? 0;
  const isFlat = centsValue < -LOCK_ENTER_CENTS;
  const isSharp = centsValue > LOCK_ENTER_CENTS;

  // 권한이 필요한 경우 권한 요청 화면 표시 (iOS는 한 번 거부하면 설정 앱에서만 허용 가능)
  if (!isLoading && needsPermission) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.permissionContainer}>
          <AppText style={[styles.permissionTitle, { color: colors.text }]}>
            {t("tuner.micPermission.title")}
          </AppText>
          <AppText
            style={[styles.permissionText, { color: colors.textSecondary }]}
          >
            {t("tuner.micPermission.message")}
          </AppText>
          <TouchableOpacity
            style={[styles.permissionButton, { backgroundColor: colors.primary }]}
            onPress={isBlocked ? openSettings : requestPermission}
          >
            <AppText style={styles.permissionButtonText}>
              {isBlocked ? t("tuner.micPermission.openSettings") : t("tuner.micPermission.allow")}
            </AppText>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={["top"]}
    >
      <ScreenBannerAd screen="tuner" />
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
      {/* Mode Toggle */}
      <View style={[styles.modeToggle, { backgroundColor: colors.surface }]}>
        <TouchableOpacity
          style={[
            styles.modeButton,
            mode === "strings" && { backgroundColor: colors.primary },
          ]}
          onPress={() => selectMode("strings")}
        >
          <AppText
            style={[
              styles.modeText,
              { color: mode === "strings" ? "#fff" : colors.textSecondary },
            ]}
          >
            STANDARD
          </AppText>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.modeButton,
            mode === "chromatic" && { backgroundColor: colors.primary },
          ]}
          onPress={() => selectMode("chromatic")}
        >
          <AppText
            style={[
              styles.modeText,
              { color: mode === "chromatic" ? "#fff" : colors.textSecondary },
            ]}
          >
            CHROMATIC
          </AppText>
        </TouchableOpacity>
      </View>

      {/* Semicircular Gauge */}
      <View style={[styles.gaugeContainer, { width: sizes.gaugeSize, height: sizes.gaugeSize / 2 + 50 }]}>
        <Svg width={sizes.gaugeSize} height={sizes.gaugeSize / 2 + 40}>
          {gaugeBackground}

          {/* Labels */}
          <SvgText
            x={sizes.gaugeSize / 2 - sizes.gaugeRadius + 10 * scale}
            y={sizes.gaugeSize / 2 + 25 * scale}
            fill={isFlat ? colors.red : colors.textSecondary}
            fontSize={14 * scale}
            fontWeight={isFlat ? "700" : "400"}
            textAnchor="middle"
          >
            FLAT
          </SvgText>
          <SvgText
            x={sizes.gaugeSize / 2 + sizes.gaugeRadius - 10 * scale}
            y={sizes.gaugeSize / 2 + 25 * scale}
            fill={isSharp ? colors.yellow : colors.textSecondary}
            fontSize={14 * scale}
            fontWeight={isSharp ? "700" : "400"}
            textAnchor="middle"
          >
            SHARP
          </SvgText>

          {/* Center indicator when locked */}
          {info.locked && (
            <Circle
              cx={sizes.gaugeSize / 2}
              cy={sizes.gaugeSize / 2 - sizes.gaugeRadius + 4 * scale}
              r={8 * scale}
              fill={colors.primary}
            />
          )}
        </Svg>

        <InTuneGlow
          locked={info.locked}
          size={sizes.gaugeSize}
          radius={sizes.gaugeRadius}
          arcPath={gaugeArcPath}
          scale={scale}
          color={colors.primary}
        />

        {/* Needle */}
        <Animated.View
          style={[
            styles.needleContainer,
            { bottom: 30 * scale },
            needleAnimatedStyle,
          ]}
        >
          <View style={[styles.needle, { width: 4 * scale, height: sizes.needleHeight, backgroundColor: gaugeColor }]} />
          <View style={[styles.needleBase, { width: 16 * scale, height: 16 * scale, borderRadius: 8 * scale, backgroundColor: gaugeColor }]} />
        </Animated.View>
      </View>

      {/* Note Display, with the instrument wheel to its right */}
      <View style={[styles.noteRow, { width: contentWidth }]}>
      <View style={styles.noteContainer}>
        <Animated.View style={noteAnimatedStyle}>
          <AppText
            style={[
              styles.note,
              { fontSize: sizes.noteSize, color: info.locked ? colors.primary : colors.text },
            ]}
          >
            {noteNames?.[0] ?? "-"}
            {info.octave !== undefined && (
              <AppText style={[styles.octave, { fontSize: sizes.octaveSize }]}>{info.octave}</AppText>
            )}
            {/* The other name on the enharmonic boundary (C# / Db, F# / Gb), kept small so the
                note stays clear of the instrument wheel */}
            {noteNames?.[1] && (
              <AppText style={[styles.altNote, { fontSize: sizes.altNoteSize, color: colors.textSecondary }]}>
                {` / ${noteNames[1]}`}
              </AppText>
            )}
          </AppText>
        </Animated.View>

        {/* Always laid out, so locking doesn't shift everything below it */}
        <Animated.View
          accessibilityElementsHidden={!info.locked}
          importantForAccessibility={info.locked ? "auto" : "no-hide-descendants"}
          style={[
            styles.lockedBadge,
            {
              opacity: info.locked ? 1 : 0,
              backgroundColor: colors.primary,
              paddingHorizontal: 16 * scale,
              paddingVertical: 6 * scale,
            },
            badgeAnimatedStyle,
          ]}
        >
          <AppText style={[styles.lockedText, { fontSize: 12 * scale }]}>IN TUNE</AppText>
        </Animated.View>
      </View>
        <View style={[styles.rollerSlot, { left: rollerLeft, top: rollerTop }]}>
          <InstrumentRoller value={settings.instrument} onChange={selectInstrument} scale={scale} />
        </View>
      </View>

      {/* Frequency Display */}
      <AppText style={[styles.hz, { fontSize: sizes.hzSize, color: colors.textSecondary }]}>
        {info.hz ? `${formatHz(info.hz)} Hz` : "---"}
      </AppText>

      {/* Cents Display */}
      <View style={styles.centsContainer}>
        <AppText
          style={[
            styles.cents,
            {
              fontSize: sizes.centsSize,
              color: info.locked
                ? colors.primary
                : isFlat
                ? colors.red
                : isSharp
                ? colors.yellow
                : colors.text,
            },
          ]}
        >
          {info.cents != null ? formatCents(info.cents) : "0.0"}
        </AppText>
        <AppText style={[styles.centsLabel, { fontSize: 14 * scale, color: colors.textSecondary }]}>
          cents
        </AppText>
      </View>

      {/* Strings (Standard Mode Only): tap one to tune it no matter what's detected */}
      {mode === "strings" && (
        <View style={[styles.stringsArea, { marginTop: 20 * scale }]}>
          <View style={[styles.stringsContainer, { gap: sizes.stringGap }]}>
            {instrument.strings.map((string) => {
              const isPinned = pinnedString === string.number;
              const isActive = info.stringNumber === string.number;
              return (
                <TouchableOpacity
                  key={string.number}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isPinned }}
                  onPress={() => pinString(isPinned ? null : string.number)}
                  style={[
                    styles.stringIndicator,
                    {
                      width: stringWidth,
                      height: sizes.stringHeight,
                      borderRadius: 8 * scale,
                      backgroundColor: isActive
                        ? colors.primary
                        : isPinned
                        ? colors.primaryLight
                        : colors.surface,
                      borderColor: isPinned || isActive ? colors.primary : "transparent",
                    },
                  ]}
                >
                  <AppText
                    style={[
                      styles.stringText,
                      { fontSize: 18 * scale, color: isActive ? "#fff" : isPinned ? colors.primary : colors.textSecondary },
                    ]}
                  >
                    {string.name}
                  </AppText>
                  <AppText
                    style={[
                      styles.stringNumber,
                      { fontSize: 10 * scale, color: isActive ? "#fff" : isPinned ? colors.primary : colors.textSecondary },
                    ]}
                  >
                    {string.number}
                  </AppText>
                </TouchableOpacity>
              );
            })}
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ selected: pinnedString == null }}
            onPress={() => pinString(null)}
            style={[
              styles.autoButton,
              {
                marginTop: 10 * scale,
                paddingHorizontal: 12 * scale,
                paddingVertical: 4 * scale,
                borderRadius: 12 * scale,
                borderColor: pinnedString == null ? colors.primary : colors.border,
                backgroundColor: pinnedString == null ? colors.primaryLight : "transparent",
              },
            ]}
          >
            <AppText
              style={[
                styles.autoText,
                { fontSize: 11 * scale, color: pinnedString == null ? colors.primary : colors.textSecondary },
              ]}
            >
              AUTO
            </AppText>
          </TouchableOpacity>
        </View>
      )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  permissionContainer: {
    alignItems: "center",
    padding: 24,
  },
  permissionTitle: {
    fontSize: 24,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 12,
  },
  permissionText: {
    fontSize: 16,
    textAlign: "center",
    lineHeight: 24,
    marginBottom: 32,
  },
  permissionButton: {
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
  },
  permissionButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  modeToggle: {
    flexDirection: "row",
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  modeButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  modeText: {
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 1,
  },
  gaugeContainer: {
    alignItems: "center",
    justifyContent: "flex-start",
    position: "relative",
  },
  needleContainer: {
    position: "absolute",
    alignItems: "center",
    transformOrigin: "center bottom",
  },
  needle: {
    borderRadius: 2,
  },
  needleBase: {
    marginTop: -4,
  },
  noteRow: {
    alignItems: "center",
  },
  noteContainer: {
    alignItems: "center",
    marginTop: 8,
    minHeight: 100,
  },
  rollerSlot: {
    position: "absolute",
  },
  note: {
    fontWeight: "800",
  },
  octave: {
    fontWeight: "600",
  },
  altNote: {
    fontWeight: "600",
  },
  lockedBadge: {
    borderRadius: 20,
    marginTop: 8,
  },
  lockedText: {
    color: "#fff",
    fontWeight: "700",
    letterSpacing: 1,
  },
  hz: {
    marginTop: 8,
  },
  centsContainer: {
    flexDirection: "row",
    alignItems: "baseline",
    marginTop: 4,
  },
  cents: {
    fontWeight: "700",
  },
  centsLabel: {
    marginLeft: 4,
  },
  stringsArea: {
    alignItems: "center",
  },
  stringsContainer: {
    flexDirection: "row",
  },
  stringIndicator: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
  },
  stringText: {
    fontWeight: "700",
  },
  stringNumber: {
    marginTop: 2,
  },
  autoButton: {
    borderWidth: 1,
  },
  autoText: {
    fontWeight: "700",
    letterSpacing: 1,
  },
});
