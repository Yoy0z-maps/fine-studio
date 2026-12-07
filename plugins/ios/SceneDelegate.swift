import UIKit

// plugins/withSceneLifecycle.js가 ios/<프로젝트>/SceneDelegate.swift로 복사한다. 여기를 고칠 것.
//
// iOS 27 SDK로 빌드한 앱은 UIScene 생명주기를 쓰지 않으면 iOS 27 기기에서 런치 스크린도 뜨기 전에
// UIKit이 앱을 멈춘다(EXC_BREAKPOINT, _UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption).
//
// AppDelegate는 예전처럼 didFinishLaunching에서 창을 만들고 React Native를 띄운다. Expo의 AppDelegate
// subscriber(dev launcher), expo-updates, 광고 SDK가 그 시점·그 창(UIApplication.delegate.window)을 찾기
// 때문이다. 이 클래스는 그 창을 scene에 붙이고, scene을 쓰면 AppDelegate 대신 scene으로 오는 URL과
// 생명주기 이벤트를 AppDelegate로 넘겨 subscriber(expo-linking, Google 로그인 등)가 예전처럼 받게 한다.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else { return }
    guard let window = UIApplication.shared.delegate?.window ?? nil else {
      assertionFailure("AppDelegate가 didFinishLaunching에서 창을 만들지 않았다")
      return
    }

    window.windowScene = windowScene
    // UIKit은 scene을 꽉 채운 창만 scene 크기 변화(회전, iPad 창 모드, 접는 기기)에 맞춰 줄인다.
    // 창은 화면 크기로 만들어졌지만 scene은 그보다 작게 시작할 수 있으니 붙이면서 맞춘다.
    window.frame = windowScene.coordinateSpace.bounds
    window.makeKeyAndVisible()
    self.window = window

    // 앱을 띄운 URL·유니버설 링크는 이제 launchOptions가 아니라 여기로 온다.
    // expo-linking이 이걸로 초기 URL을 기록하고 expo-router가 그 URL로 시작한다.
    connectionOptions.urlContexts.forEach(openURL)
    connectionOptions.userActivities.forEach(continueUserActivity)
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    URLContexts.forEach(openURL)
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    continueUserActivity(userActivity)
  }

  func sceneDidBecomeActive(_ scene: UIScene) {
    UIApplication.shared.delegate?.applicationDidBecomeActive?(UIApplication.shared)
  }

  func sceneWillResignActive(_ scene: UIScene) {
    UIApplication.shared.delegate?.applicationWillResignActive?(UIApplication.shared)
  }

  func sceneWillEnterForeground(_ scene: UIScene) {
    UIApplication.shared.delegate?.applicationWillEnterForeground?(UIApplication.shared)
  }

  func sceneDidEnterBackground(_ scene: UIScene) {
    UIApplication.shared.delegate?.applicationDidEnterBackground?(UIApplication.shared)
  }

  private func openURL(_ context: UIOpenURLContext) {
    var options: [UIApplication.OpenURLOptionsKey: Any] = [
      .openInPlace: context.options.openInPlace
    ]
    if let sourceApplication = context.options.sourceApplication {
      options[.sourceApplication] = sourceApplication
    }
    if let annotation = context.options.annotation {
      options[.annotation] = annotation
    }
    _ = UIApplication.shared.delegate?.application?(UIApplication.shared, open: context.url, options: options)
  }

  private func continueUserActivity(_ userActivity: NSUserActivity) {
    _ = UIApplication.shared.delegate?.application?(
      UIApplication.shared,
      continue: userActivity,
      restorationHandler: { _ in }
    )
  }
}
