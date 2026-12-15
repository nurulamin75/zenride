@preconcurrency import GoogleSignIn
import SwiftUI

@main
struct ZenRideApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @State private var store = Store()
    @State private var backup = Backup()
    @State private var ride = RideRecorder()
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .environment(backup)
                .environment(ride)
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

enum AppTab: Hashable { case home, log, insights, files, settings }

struct RootView: View {
    @Environment(Store.self) private var store
    @Environment(Backup.self) private var backup
    @Environment(RideRecorder.self) private var ride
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
                Tab(L("Files"), systemImage: "folder", value: AppTab.files) {
                    NavigationStack { DocumentsView(root: true) }
                }
                Tab(L("Settings"), systemImage: "gearshape", value: AppTab.settings) { SettingsView() }
                    .badge(backup.error != nil ? Text(verbatim: "!") : nil)
            }
            // Rebuild every screen when the language changes so all text switches at once.
            .id(store.settings.language)
            .sensoryFeedback(.selection, trigger: tab)
            .onChange(of: router.quickAdd, initial: true) { _, new in if new != nil { tab = .home } }
            // While a trip records, a pill floats above the tab bar on every tab.
            .overlay(alignment: .bottom) {
                if !ride.presented { RidePill { ride.presented = true }.padding(.bottom, 70) }
            }
            .fullScreenCover(isPresented: Binding(get: { ride.presented }, set: { ride.presented = $0 })) {
                RideRecorderView { trip in ride.savedTrip = trip }
            }
            .sheet(item: Binding(get: { ride.presented ? nil : ride.savedTrip }, set: { ride.savedTrip = $0 })) { trip in
                TripFormView(existing: store.data.trips.first { $0.id == trip.id } ?? trip)
            }
        }
    }
}
