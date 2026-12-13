@preconcurrency import GoogleSignIn
import SwiftUI

@main
struct ZenRideApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @State private var store = Store()
    @State private var backup = Backup()
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .environment(backup)
                .environment(\.locale, Lang.locale(store.settings.language.rawValue))
                .preferredColorScheme(store.settings.theme == .system ? nil : store.settings.theme == .dark ? .dark : .light)
                .onAppear { backup.attach(store) }
                .onOpenURL { GIDSignIn.sharedInstance.handle($0) }
                .task(id: store.revision) { await Notifications.reschedule(store.data) }
                .onChange(of: store.settings.language, initial: true) {
                    UIApplication.shared.shortcutItems = [QuickAdd.fuel.shortcutItem, QuickAdd.expense.shortcutItem]
                }
        }
        .onChange(of: phase) { _, new in
            if new == .background { backup.flush() }
        }
    }
}

enum AppTab: Hashable { case home, log, insights, settings }

struct RootView: View {
    @Environment(Store.self) private var store
    @Environment(Backup.self) private var backup
    @State private var tab: AppTab = .home
    private let router = Router.shared

    var body: some View {
        if store.data.vehicles.isEmpty {
            WelcomeView()
        } else {
            // The system tab bar is Liquid Glass on iOS 26: drag across it to switch tabs.
            TabView(selection: $tab) {
                Tab(L("Home"), systemImage: "house", value: AppTab.home) { HomeView() }
                Tab(L("Log"), systemImage: "list.bullet.rectangle", value: AppTab.log) { LogView() }
                Tab(L("Insights"), systemImage: "chart.pie", value: AppTab.insights) { InsightsView() }
                Tab(L("Settings"), systemImage: "gearshape", value: AppTab.settings) { SettingsView() }
                    .badge(backup.error != nil ? Text(verbatim: "!") : nil)
            }
            // Rebuild every screen when the language changes so all text switches at once.
            .id(store.settings.language)
            .sensoryFeedback(.selection, trigger: tab)
            .onChange(of: router.quickAdd, initial: true) { _, new in if new != nil { tab = .home } }
        }
    }
}
