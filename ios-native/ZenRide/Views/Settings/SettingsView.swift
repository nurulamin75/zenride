import SwiftUI
import UniformTypeIdentifiers

struct BackupFile: FileDocument {
    static let readableContentTypes: [UTType] = [.json]
    var data: Data
    init(data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws { data = configuration.file.regularFileContents ?? Data() }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: data) }
}

/// Restore helpers shared by Settings and the welcome screen.
@MainActor
struct Restore {
    let store: Store
    let backup: Backup

    func decode(_ url: URL) throws -> AppData {
        let ok = url.startAccessingSecurityScopedResource()
        defer { if ok { url.stopAccessingSecurityScopedResource() } }
        do { return try JSONDecoder().decode(AppData.self, from: try Data(contentsOf: url)) } catch {
            throw NSError(domain: "ZenRide", code: 1, userInfo: [NSLocalizedDescriptionKey: "That file isn't a ZenRide backup."])
        }
    }

    static func summary(_ d: AppData) -> String {
        "\(d.vehicles.count) vehicle\(d.vehicles.count == 1 ? "" : "s"), \(d.fuel.count) fill-ups, \(d.services.count) services"
    }
}

struct SettingsView: View {
    @Environment(Store.self) private var store
    @Environment(Backup.self) private var backup
    @State private var exporting = false
    @State private var importing = false
    @State private var pendingRestore: (AppData, String)?
    @State private var message: String?
    @State private var confirmDisconnect = false

    var body: some View {
        @Bindable var store = store
        let s = store.settings
        NavigationStack {
            Form {
                Section {
                    driveCard
                    if backup.connected {
                        Toggle(isOn: Binding(get: { s.autoBackup }, set: { v in store.update { $0.autoBackup = v } })) {
                            Label("Back up automatically", systemImage: "arrow.triangle.2.circlepath.icloud")
                        }
                        .tint(.green)
                        Button("Disconnect Google Drive", systemImage: "rectangle.portrait.and.arrow.right", role: .destructive) { confirmDisconnect = true }
                    }
                } footer: {
                    Text("Saved as ZenRide/zenride-backup.json in your Drive — the same backup the web and Android apps use. ZenRide can only see files it created.")
                }

                Section {
                    Button("Export backup file", systemImage: "square.and.arrow.up") { exporting = true }
                    Button("Import backup file", systemImage: "square.and.arrow.down") { importing = true }
                } header: { Text("On this device") } footer: { Text("Importing replaces what's on this device.") }

                Section("Units & display") {
                    Picker(selection: Binding(get: { s.currency }, set: { v in store.update { $0.currency = v } })) {
                        ForEach(currencies, id: \.value) { Text($0.label).tag($0.value) }
                    } label: { Label("Currency", systemImage: "banknote") }
                    Picker(selection: Binding(get: { s.distanceUnit }, set: { v in store.update { $0.distanceUnit = v } })) {
                        Text("Kilometres").tag(DistanceUnit.km); Text("Miles").tag(DistanceUnit.mi)
                    } label: { Label("Distance", systemImage: "ruler") }
                    Picker(selection: Binding(get: { s.volumeUnit }, set: { v in store.update { $0.volumeUnit = v } })) {
                        Text("Litres").tag(VolumeUnit.L); Text("Gallons").tag(VolumeUnit.gal)
                    } label: { Label("Fuel volume", systemImage: "drop") }
                    Picker(selection: Binding(get: { s.theme }, set: { v in store.update { $0.theme = v } })) {
                        Text("Automatic").tag(Theme.system); Text("Light").tag(Theme.light); Text("Dark").tag(Theme.dark)
                    } label: { Label("Appearance", systemImage: "circle.lefthalf.filled") }
                }

                Section("Garage") {
                    NavigationLink { VehiclesView() } label: {
                        LabeledContent { Text("\(store.data.vehicles.count)") } label: { Label("Vehicles", systemImage: "motorcycle") }
                    }
                }

                Section {
                    Link(destination: URL(string: "https://zen.thenurulamin.com")!) { Label("Website", systemImage: "globe") }
                    Link(destination: URL(string: "https://zen.thenurulamin.com/privacy")!) { Label("Privacy policy", systemImage: "hand.raised") }
                } footer: {
                    Text("ZenRide \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "") · Your data stays on your iPhone and in your own Drive.")
                }
            }
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar(removing: .title) // the logo stands in for the title
            .contentMargins(.top, 4, for: .scrollContent)
            .toolbar {
                // The brand fills the top bar (no glass capsule behind it).
                ToolbarItem(placement: .topBarLeading) {
                    Image("Logo").resizable().scaledToFit().frame(width: 133, height: 22).fixedSize().accessibilityLabel("ZenRide")
                }
                .sharedBackgroundVisibility(.hidden)
            }
            .tint(Color(.label))
            .fileExporter(isPresented: $exporting, document: BackupFile(data: store.encoded(pretty: true)), contentType: .json, defaultFilename: "zenride-backup-\(Day.today)") { result in
                if case .success = result { message = "Backup saved" }
            }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
                do { pendingRestore = (try Restore(store: store, backup: backup).decode(try result.get()), "file") } catch { message = error.localizedDescription }
            }
            .restoreConfirmation($pendingRestore, store: store, backup: backup)
            .confirmationDialog("Disconnect Google Drive?", isPresented: $confirmDisconnect, titleVisibility: .visible) {
                Button("Disconnect", role: .destructive) { backup.disconnect() }
            } message: { Text("Your backup stays in Drive. This iPhone will stop backing up.") }
            .alert(message ?? "", isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })) { Button("OK") {} }
        }
    }

    private var driveCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                Bubble(symbol: backup.connected ? "checkmark.icloud" : "icloud")
                VStack(alignment: .leading, spacing: 2) {
                    Text(backup.connected ? "Google Drive" : "Back up to Drive").font(.headline)
                    Text(backup.connected ? (backup.email ?? "Connected") : "Keep your log safe if you lose your phone")
                        .font(.footnote).foregroundStyle(.secondary).lineLimit(1)
                }
                Spacer()
                if backup.busy { ProgressView() }
            }
            if let err = backup.error {
                Label(err, systemImage: "exclamationmark.triangle.fill").font(.footnote).foregroundStyle(.red)
            } else if backup.connected {
                Text(status).font(.footnote).foregroundStyle(.secondary)
            }
            HStack(spacing: 10) {
                if backup.connected {
                    Button { Task { await backup.backupNow() } } label: { Text("Back up now").frame(maxWidth: .infinity).foregroundStyle(Color(.systemBackground)) }
                        .buttonStyle(.glassProminent)
                    Button { Task { await restoreFromDrive() } } label: { Text("Restore").frame(maxWidth: .infinity) }
                        .buttonStyle(.glass)
                } else {
                    Button { Task { await connect() } } label: { Text("Connect Google Drive").frame(maxWidth: .infinity).foregroundStyle(Color(.systemBackground)) }
                        .buttonStyle(.glassProminent)
                }
            }
            .disabled(backup.busy)
            .controlSize(.large)
        }
        .padding(.vertical, 6)
        .listRowBackground(Color.sky)
    }

    private var status: String {
        if backup.busy { return "Syncing…" }
        if backup.hasPendingChanges { return "Changes waiting to back up" }
        guard let t = backup.lastBackupAt else { return "Not backed up yet" }
        return "Backed up \(t.formatted(.relative(presentation: .named)))"
    }

    private func connect() async {
        guard let exists = await backup.connect() else { return }
        if exists, store.data.vehicles.isEmpty || store.data.updatedAt == 0 {
            await restoreFromDrive()
        } else if !exists {
            await backup.backupNow()
        } else {
            message = "A ZenRide backup already exists in your Drive. Use Restore to bring it here, or Back up now to replace it with this iPhone's data."
        }
    }

    private func restoreFromDrive() async {
        do {
            if let remote = try await backup.fetchRemote() { pendingRestore = (remote, "Google Drive") } else { message = "No backup found in your Drive yet." }
        } catch {}
    }
}

extension View {
    func restoreConfirmation(_ pending: Binding<(AppData, String)?>, store: Store, backup: Backup) -> some View {
        confirmationDialog(
            "Restore from \(pending.wrappedValue?.1 ?? "backup")?",
            isPresented: Binding(get: { pending.wrappedValue != nil }, set: { if !$0 { pending.wrappedValue = nil } }),
            titleVisibility: .visible
        ) {
            Button("Restore", role: store.data.vehicles.isEmpty ? nil : .destructive) {
                if let d = pending.wrappedValue?.0 { backup.applyRestore(d) }
            }
        } message: {
            if let d = pending.wrappedValue?.0 {
                Text("Backup contains \(Restore.summary(d)).\(store.data.vehicles.isEmpty ? "" : " Everything on this iPhone will be replaced.")")
            }
        }
    }
}

struct VehiclesView: View {
    @Environment(Store.self) private var store
    @State private var editor: Editor?
    var body: some View {
        List {
            ForEach(store.data.vehicles) { v in
                Button { editor = .vehicle(v) } label: {
                    HStack(spacing: 14) {
                        Bubble(symbol: v.type.symbol, size: 44)
                        VStack(alignment: .leading) {
                            Text(v.name).font(.headline)
                            Text([v.subtitle, "\(Num.n(store.data.currentOdometer(v))) \(store.settings.distanceUnit.rawValue)"].filter { !$0.isEmpty }.joined(separator: " · "))
                                .font(.subheadline).foregroundStyle(.secondary)
                        }
                        Spacer()
                        if v.id == store.activeVehicle?.id { Image(systemName: "checkmark").foregroundStyle(.tint) }
                    }
                }
                .buttonStyle(.plain)
            }
        }
        .navigationTitle("Vehicles")
        .toolbar { Button("Add vehicle", systemImage: "plus") { editor = .vehicle(nil) } }
        .editorSheet($editor)
    }
}

struct WelcomeView: View {
    @Environment(Store.self) private var store
    @Environment(Backup.self) private var backup
    @State private var addVehicle = false
    @State private var importing = false
    @State private var pendingRestore: (AppData, String)?
    @State private var message: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Image("Logo").resizable().scaledToFit().frame(height: 30).accessibilityLabel("ZenRide").padding(.top, 24)
            (Text("Every ").fontWeight(.light) + Text("litre").fontWeight(.bold) + Text(",\nevery ").fontWeight(.light) + Text("kilometre").fontWeight(.bold) + Text(".").fontWeight(.light))
                .font(.system(size: 40)).padding(.top, 28)
            Text("A quiet logbook for your bike, scooter or car.").foregroundStyle(.secondary).padding(.top, 10)
            VStack(spacing: 10) {
                feature("drop", "Real mileage, even from partial fills", .lilac)
                feature("wrench.adjustable", "Oil reminders by km or date", .sky)
                feature("icloud", "Backed up to your own Drive", .rose)
            }
            .padding(.top, 26)
            Spacer()
            VStack(spacing: 10) {
                Button { addVehicle = true } label: { Text("Add your first vehicle").frame(maxWidth: .infinity) }
                    .buttonStyle(.glassProminent).tint(.sun).foregroundStyle(Color.ink)
                Button { Task { await restore() } } label: { Text("Restore from Google Drive").frame(maxWidth: .infinity) }
                    .buttonStyle(.glass)
                Button("Import a backup file") { importing = true }.foregroundStyle(.secondary).padding(.top, 4)
            }
            .controlSize(.extraLarge)
            .font(.headline)
        }
        .padding(.horizontal, 20)
        .padding(.bottom, 12)
        .sheet(isPresented: $addVehicle) { VehicleFormView(existing: nil) }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
            do { pendingRestore = (try Restore(store: store, backup: backup).decode(try result.get()), "file") } catch { message = error.localizedDescription }
        }
        .restoreConfirmation($pendingRestore, store: store, backup: backup)
        .alert(message ?? "", isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })) { Button("OK") {} }
    }

    private func feature(_ symbol: String, _ text: String, _ tone: Tone) -> some View {
        HStack(spacing: 14) {
            Bubble(symbol: symbol, size: 44)
            Text(text).font(.subheadline.weight(.medium))
            Spacer()
        }
        .padding(10)
        .background(tone.fill, in: .capsule)
    }

    private func restore() async {
        guard await backup.connect() != nil else { if let e = backup.error { message = e }; return }
        do {
            if let remote = try await backup.fetchRemote() { pendingRestore = (remote, "Google Drive") } else { message = "No backup found in your Drive yet." }
        } catch { message = error.localizedDescription }
    }
}
