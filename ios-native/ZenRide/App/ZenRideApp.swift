@preconcurrency import GoogleSignIn
import SwiftUI

@main
struct ZenRideApp: App {
    @State private var store = Store()
    @State private var backup = Backup()
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .environment(backup)
                .preferredColorScheme(store.settings.theme == .system ? nil : store.settings.theme == .dark ? .dark : .light)
                .onAppear { backup.attach(store) }
                .onOpenURL { GIDSignIn.sharedInstance.handle($0) }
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

    var body: some View {
        if store.data.vehicles.isEmpty {
            WelcomeView()
        } else {
            // The system tab bar is Liquid Glass on iOS 26: drag across it to switch tabs.
            TabView(selection: $tab) {
                Tab("Home", systemImage: "house", value: AppTab.home) { HomeView() }
                Tab("Log", systemImage: "list.bullet.rectangle", value: AppTab.log) { LogView() }
                Tab("Insights", systemImage: "chart.pie", value: AppTab.insights) { InsightsView() }
                Tab("Settings", systemImage: "gearshape", value: AppTab.settings) { SettingsView() }
                    .badge(backup.error != nil ? Text("!") : nil)
            }
            .sensoryFeedback(.selection, trigger: tab)
        }
    }
}
