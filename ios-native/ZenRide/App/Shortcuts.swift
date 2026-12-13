import AppIntents
import Observation
import UIKit

/// A form to open as soon as the app is on screen (Siri, Shortcuts, Home Screen quick actions).
enum QuickAdd: String, Sendable {
    case fuel, expense

    var title: String { self == .fuel ? L("Log fuel") : L("Log expense") }
    var symbol: String { self == .fuel ? "fuelpump" : "creditcard" }
    private static let typePrefix = "com.thenurulamin.zenride."

    var shortcutItem: UIApplicationShortcutItem {
        UIApplicationShortcutItem(type: Self.typePrefix + rawValue, localizedTitle: title, localizedSubtitle: nil,
                                  icon: UIApplicationShortcutIcon(systemImageName: symbol))
    }

    init?(_ item: UIApplicationShortcutItem) {
        self.init(rawValue: item.type.replacingOccurrences(of: Self.typePrefix, with: ""))
    }
}

@MainActor
@Observable
final class Router {
    static let shared = Router()
    var quickAdd: QuickAdd?
}

struct LogFuelIntent: AppIntent {
    static let title: LocalizedStringResource = "Log fuel"
    static let supportedModes: IntentModes = .foreground

    @MainActor
    func perform() async throws -> some IntentResult {
        Router.shared.quickAdd = .fuel
        return .result()
    }
}

struct LogExpenseIntent: AppIntent {
    static let title: LocalizedStringResource = "Log expense"
    static let supportedModes: IntentModes = .foreground

    @MainActor
    func perform() async throws -> some IntentResult {
        Router.shared.quickAdd = .expense
        return .result()
    }
}

struct ZenRideShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: LogFuelIntent(), phrases: ["Log fuel in \(.applicationName)", "Add fuel in \(.applicationName)"],
                    shortTitle: "Log fuel", systemImageName: "fuelpump")
        AppShortcut(intent: LogExpenseIntent(), phrases: ["Log expense in \(.applicationName)", "Add expense in \(.applicationName)"],
                    shortTitle: "Log expense", systemImageName: "creditcard")
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        if let item = options.shortcutItem { Router.shared.quickAdd = QuickAdd(item) }
        let config = UISceneConfiguration(name: nil, sessionRole: session.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}

final class SceneDelegate: NSObject, UIWindowSceneDelegate {
    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem) async -> Bool {
        Router.shared.quickAdd = QuickAdd(shortcutItem)
        return Router.shared.quickAdd != nil
    }
}
