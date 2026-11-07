import AppText, { pickFontFamily } from "@/components/AppText";
import { useColors } from "@/contexts/ThemeContext";
import { LANGUAGES, SupportedLanguage } from "@/utils/language";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Each name is drawn in a font that has all of its glyphs, so none is pieced together from two
// fonts or shown in another language's glyph forms: Pretendard has no Han characters at all, and
// PretendardJP has the Japanese ones but not 简体. The Chinese name takes PingFang SC on iOS and
// the system font (Noto Sans CJK, every glyph) on Android.
const nameFont = (code: SupportedLanguage): TextStyle => {
  if (code === "zh") return Platform.OS === "ios" ? { fontFamily: "PingFang SC" } : {};
  return { fontFamily: pickFontFamily(code === "ja" ? "PretendardJP" : "Pretendard") };
};

/** A language's own name for itself, e.g. 日本語 whatever language the app is in. */
export function LanguageName({
  code,
  style,
}: {
  code: SupportedLanguage;
  style?: StyleProp<TextStyle>;
}) {
  const name = LANGUAGES.find((l) => l.code === code)?.name;
  return <Text style={[style, nameFont(code)]}>{name}</Text>;
}

type Props = {
  visible: boolean;
  selected: SupportedLanguage;
  onSelect: (code: SupportedLanguage) => void;
  onClose: () => void;
};

/**
 * A bottom sheet listing the app's languages, each in its own name. The backdrop fades while the
 * opaque sheet slides, in and out; the modal stays up until the sheet is down.
 */
export default function LanguageSheet({ visible, selected, onSelect, onClose }: Props) {
  const { t } = useTranslation("common");
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const [sheetHeight, setSheetHeight] = useState(windowHeight); // off screen until measured
  const progress = useRef(new Animated.Value(0)).current; // 0 hidden, 1 shown

  useEffect(() => {
    if (visible) {
      setMounted(true); // slides in from onShow, once the modal is up
      return;
    }
    Animated.timing(progress, {
      toValue: 0,
      duration: 200,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, progress]);

  const slideIn = () => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={slideIn}
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t("settings.cancel")}
          />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          onLayout={(e) => setSheetHeight(e.nativeEvent.layout.height)}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              paddingBottom: insets.bottom + 8,
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [sheetHeight, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={styles.header}>
            <AppText style={[styles.title, { color: colors.text }]}>
              {t("settings.language")}
            </AppText>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={t("settings.cancel")}
            >
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {LANGUAGES.map((lang, index) => {
            const isSelected = lang.code === selected;
            return (
              <TouchableOpacity
                key={lang.code}
                style={[
                  styles.option,
                  index < LANGUAGES.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  },
                ]}
                onPress={() => onSelect(lang.code)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                testID={`language-option-${lang.code}`}
              >
                <LanguageName
                  code={lang.code}
                  style={[styles.optionLabel, { color: isSelected ? colors.primary : colors.text }]}
                />
                {isSelected && <Ionicons name="checkmark" size={22} color={colors.primary} />}
              </TouchableOpacity>
            );
          })}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  sheet: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 20,
    paddingBottom: 8,
    paddingHorizontal: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 15,
    paddingHorizontal: 20,
  },
  optionLabel: {
    fontSize: 16,
  },
});
