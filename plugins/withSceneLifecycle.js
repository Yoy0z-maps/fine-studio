const { withInfoPlist, withXcodeProject, IOSConfig } = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

// iOS 27 SDK(Xcode 27)로 빌드한 앱은 UIScene 생명주기를 쓰지 않으면 iOS 27 기기에서 런치 스크린도
// 뜨기 전에 종료된다(EXC_BREAKPOINT, _UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption).
// Expo SDK 54의 prebuild 템플릿은 scene을 쓰지 않으므로(Expo는 SDK 57에서 opt-in, 58부터 기본 지원)
// scene manifest를 Info.plist에 넣고 SceneDelegate.swift를 앱 타깃에 추가한다.
// AppDelegate는 바꾸지 않는다. 이유는 plugins/ios/SceneDelegate.swift 주석 참고.
const SCENE_DELEGATE_SOURCE = path.join(__dirname, "ios", "SceneDelegate.swift");
const SCENE_DELEGATE_FILE = "SceneDelegate.swift";

function withSceneManifest(config) {
  return withInfoPlist(config, (config) => {
    config.modResults.UIApplicationSceneManifest = {
      // 창(React Native 인스턴스)은 하나뿐이다. iPad에서 창을 여러 개 열지 못하게 한다.
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: "Default Configuration",
            UISceneDelegateClassName: "$(PRODUCT_MODULE_NAME).SceneDelegate",
          },
        ],
      },
    };
    return config;
  });
}

function withSceneDelegateFile(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const projectName = config.modRequest.projectName;
    const target = path.join(config.modRequest.platformProjectRoot, projectName, SCENE_DELEGATE_FILE);

    fs.writeFileSync(target, fs.readFileSync(SCENE_DELEGATE_SOURCE, "utf8"));

    const filepath = `${projectName}/${SCENE_DELEGATE_FILE}`;
    if (!project.hasFile(filepath)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath,
        groupName: projectName,
        project,
      });
    }
    return config;
  });
}

module.exports = function withSceneLifecycle(config) {
  return withSceneDelegateFile(withSceneManifest(config));
};
