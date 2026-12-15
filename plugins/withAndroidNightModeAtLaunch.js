const { withMainApplication } = require("expo/config-plugins");

// Applies app.json's userInterfaceStyle ("dark" here: every app theme is dark) when the process
// starts, before the first activity exists. expo-system-ui sets the same AppCompat night mode, but
// only from MainActivity's onCreate: React Native has already chosen the system bar colors from
// the system's light/dark setting by then (light 3-button navigation bar on a dark app), and the
// activity keeps its day configuration, so Alerts and dialogs stay light as well.
const MARKER = "// [withAndroidNightModeAtLaunch]";
const IMPORT = "import androidx.appcompat.app.AppCompatDelegate";

const NIGHT_MODES = {
  dark: "AppCompatDelegate.MODE_NIGHT_YES",
  light: "AppCompatDelegate.MODE_NIGHT_NO",
};

module.exports = function withAndroidNightModeAtLaunch(config) {
  const style = config.android?.userInterfaceStyle ?? config.userInterfaceStyle;
  const nightMode = NIGHT_MODES[style];
  // "automatic" (or unset) follows the system, which is AppCompat's default anyway.
  if (!nightMode) return config;

  return withMainApplication(config, (config) => {
    if (config.modResults.language !== "kt") {
      throw new Error("withAndroidNightModeAtLaunch: MainApplication must be Kotlin");
    }
    let contents = config.modResults.contents;
    if (contents.includes(MARKER)) return config;

    if (!contents.includes(IMPORT)) {
      contents = contents.replace(/^(package [^\n]+\n)/m, `$1${IMPORT}\n`);
    }
    const onCreate = /(override fun onCreate\(\) \{\n\s*super\.onCreate\(\)\n)/;
    if (!onCreate.test(contents)) {
      throw new Error("withAndroidNightModeAtLaunch: MainApplication.onCreate not found");
    }
    contents = contents.replace(
      onCreate,
      `$1    ${MARKER}\n    AppCompatDelegate.setDefaultNightMode(${nightMode})\n`
    );
    config.modResults.contents = contents;
    return config;
  });
};
