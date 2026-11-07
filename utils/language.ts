import i18n from "@/app/i18n/i18n";
import AsyncStorage from "@react-native-async-storage/async-storage";

const LANGUAGE_KEY = "app_language";

/**
 * The app's languages, each named in itself so anyone can find their own whatever the app is
 * showing: a Japanese speaker looks for 日本語, not for the current language's word for it.
 */
export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "ko", name: "한국어" },
  { code: "ja", name: "日本語" },
  { code: "zh", name: "简体中文" },
  { code: "es", name: "Español" },
  { code: "fr", name: "Français" },
] as const;

export type SupportedLanguage = (typeof LANGUAGES)[number]["code"];

/**
 * The supported language for an i18next language code; one the app doesn't have (a device in
 * German) is shown in English. Pass `i18n.resolvedLanguage` from `useTranslation()`: the React
 * Compiler memoizes calls by their arguments, so reading i18n in here would stay stale.
 */
export function toSupportedLanguage(code: string | undefined): SupportedLanguage {
  return LANGUAGES.find((l) => l.code === code)?.code ?? "en";
}

export const languageRepo = {
  async load() {
    const saved = await AsyncStorage.getItem(LANGUAGE_KEY);
    if (saved) {
      await i18n.changeLanguage(saved);
    }
  },

  async set(lng: SupportedLanguage) {
    await AsyncStorage.setItem(LANGUAGE_KEY, lng);
    await i18n.changeLanguage(lng);
  },
};
