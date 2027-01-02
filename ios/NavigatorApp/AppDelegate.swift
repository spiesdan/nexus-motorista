import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import UIKit
import TSBackgroundFetch

class AppDelegate: RCTAppDelegate {
    override func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        // Keeps notification actions answered during a background launch until JavaScript can take them.
        NavigatorNotificationActionBuffer.start()
         // Initialize ReactNativeNotifications
        RNNotifications.startMonitorNotifications()

        // [REQUIRED by react-native-background-geolocation 5] registers the background-fetch
        // task (com.transistorsoft.fetch) before launch finishes, as iOS requires.
        TSBackgroundFetch.sharedInstance().didFinishLaunching()

        moduleName = "NexusMotorista"
        dependencyProvider = RCTAppDependencyProvider()

        return super.application(application, didFinishLaunchingWithOptions: launchOptions)
    }

    @objc override func application(
        _ application: UIApplication,
        open url: URL,
        options: [UIApplication.OpenURLOptionsKey: Any] = [:]
    ) -> Bool {
        // Deep links do app passam pelo RCTLinkingManager (sem Google/Apple sign-in).
        return RCTLinkingManager.application(application, open: url, options: options)
    }

    override func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
      RNNotifications.didRegisterForRemoteNotifications(withDeviceToken: deviceToken)
    }

    override func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        RNNotifications.didFailToRegisterForRemoteNotificationsWithError(error)
    }

    override func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any], fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        RNNotifications.didReceiveBackgroundNotification(userInfo, withCompletionHandler: completionHandler)
    }

    override func sourceURL(for _: RCTBridge) -> URL? {
        bundleURL()
    }

    override func bundleURL() -> URL? {
        #if DEBUG
            return RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
        #else
            return Bundle.main.url(forResource: "main", withExtension: "jsbundle")
        #endif
    }

    override func customize(_ rootView: RCTRootView!) {
        // xtool 2.0.0-beta.6 nao emula ibtool: sem storyboard nativo de BootSplash;
        // o launch usa UILaunchScreen (Info.plist, UIColorName=BootSplashColor #04060B)
        // e a LaunchCurtain do JS cobre a abertura.
        super.customize(rootView)
    }
}

@main
class MainApp {
    static func main() {
        UIApplicationMain(
            CommandLine.argc,
            CommandLine.unsafeArgv,
            nil,
            NSStringFromClass(AppDelegate.self)
        )
    }
}
