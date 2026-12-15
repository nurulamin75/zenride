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
            throw NSError(domain: "ZenRide", code: 1, userInfo: [NSLocalizedDescriptionKey: L("That file isn't a ZenRide backup.")])
        }
    }

    static func summary(_ d: AppData) -> String {
        [
            d.vehicles.count == 1 ? L("1 vehicle") : L("%@ vehicles", "\(d.vehicles.count)"),
            L("%@ fill-ups", "\(d.fuel.count)"),
            L("%@ services", "\(d.services.count)"),
            L("%@ expenses", "\(d.expenses.count)"),
            L("%@ trips", "\(d.trips.count)"),
        ].joined(separator: ", ")
    }
}

struct SettingsView: View {
    @Environment(Store.self) private var store
    @Environment(Backup.self) private var backup
    @State private var pendingRestore: (AppData, String)?
    @State private var message: String?
    @State private var confirmDisconnect = false

    var body: some View {
        let s = store.settings
        NavigationStack {
            Form {
                Section {
                    driveCard
                    if backup.connected {
                        Toggle(isOn: Binding(get: { s.autoBackup }, set: { v in store.update { $0.autoBackup = v } })) {
                            Label(L("Back up automatically"), systemImage: "arrow.triangle.2.circlepath.icloud").labelStyle(.tile(.tileGreen))
                        }
                        .tint(.green)
                        Button(L("Disconnect Google Drive"), systemImage: "rectangle.portrait.and.arrow.right", role: .destructive) { confirmDisconnect = true }.labelStyle(.tile(.tileRed))
                    }
                }

                Section {
                    NavigationLink { ConfigurationSettings() } label: { Label(L("Configuration"), systemImage: "slider.horizontal.3").labelStyle(.tile(.tileGray)) }
                    NavigationLink { BackupSettings() } label: { Label(L("Backup"), systemImage: "externaldrive").labelStyle(.tile(.tileBlue)) }
                }

                Section(L("Garage")) {
                    NavigationLink { VehiclesView() } label: {
                        LabeledContent { Text("\(store.data.vehicles.count)") } label: { Label(L("Vehicles"), systemImage: "motorcycle").labelStyle(.tile(.tileInk)) }
                    }
                    NavigationLink { DocumentsView() } label: {
                        LabeledContent { Text("\(store.data.docs.count)") } label: { Label(L("Documents"), systemImage: "doc.text").labelStyle(.tile(.tileBlue)) }
                    }
                }

                Section {
                    Link(destination: URL(string: "https://zen.thenurulamin.com")!) { Label(L("Website"), systemImage: "globe").labelStyle(.tile(.tileGray)) }
                    Link(destination: URL(string: "https://zen.thenurulamin.com/privacy")!) { Label(L("Privacy policy"), systemImage: "hand.raised").labelStyle(.tile(.tileGray)) }
                    Link(destination: URL(string: "mailto:hello@thenurulamin.com?subject=ZenRide%20feedback")!) {
                        Label(L("Send feedback"), systemImage: "envelope").labelStyle(.tile(.tileBlue))
                    }
                }
            }
            .navigationTitle(L("Settings"))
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
            .restoreConfirmation($pendingRestore, store: store, backup: backup)
            .confirmationDialog(L("Disconnect Google Drive?"), isPresented: $confirmDisconnect, titleVisibility: .visible) {
                Button(L("Disconnect"), role: .destructive) { backup.disconnect() }
            } message: { Text(L("Your backup stays in Drive. This iPhone will stop backing up.")) }
            .alert(message ?? "", isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })) { Button(L("OK")) {} }
        }
    }

    private var driveCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                Bubble(symbol: backup.connected ? "checkmark.icloud" : "icloud")
                VStack(alignment: .leading, spacing: 2) {
                    Text(backup.connected ? "Google Drive" : L("Back up to Drive")).font(.headline)
                    Text(backup.connected ? (backup.email ?? L("Connected")) : L("Keep your log safe if you lose your phone"))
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
                    Button { Task { await backup.backupNow() } } label: { Text(L("Back up now")).frame(maxWidth: .infinity).foregroundStyle(Color(.systemBackground)) }
                        .buttonStyle(.glassProminent)
                    Button { Task { await restoreFromDrive() } } label: { Text(L("Restore")).frame(maxWidth: .infinity) }
                        .buttonStyle(.glass)
                } else {
                    Button { Task { await connect() } } label: { Text(L("Connect Google Drive")).frame(maxWidth: .infinity).foregroundStyle(Color(.systemBackground)) }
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
        if backup.busy { return L("Syncing…") }
        if backup.hasPendingChanges { return L("Changes waiting to back up") }
        guard let t = backup.lastBackupAt else { return L("Not backed up yet") }
        return L("Backed up %@", t.formatted(.relative(presentation: .named).locale(Lang.locale)))
    }

    private func connect() async {
        guard let exists = await backup.connect() else { return }
        if exists, store.data.vehicles.isEmpty || store.data.updatedAt == 0 {
            await restoreFromDrive()
        } else {
            await backup.backupNow()
        }
    }

    private func restoreFromDrive() async {
        do {
            if let remote = try await backup.fetchRemote() { pendingRestore = (remote, "Google Drive") } else { message = L("No backup found in your Drive yet.") }
        } catch {}
    }
}

extension View {
    func restoreConfirmation(_ pending: Binding<(AppData, String)?>, store: Store, backup: Backup) -> some View {
        confirmationDialog(
            L("Restore from %@?", pending.wrappedValue?.1 ?? L("backup")),
            isPresented: Binding(get: { pending.wrappedValue != nil }, set: { if !$0 { pending.wrappedValue = nil } }),
            titleVisibility: .visible
        ) {
            Button(L("Restore")) {
                if let d = pending.wrappedValue?.0 { backup.applyRestore(d) }
            }
        } message: {
            if let d = pending.wrappedValue?.0 {
                Text(L("Backup contains %@.", Restore.summary(d)) + (store.data.vehicles.isEmpty ? ""
                    : " " + L("Entries from the backup are combined with this device. Nothing here is lost; the newest edit wins.")))
            }
        }
    }
}

struct ConfigurationSettings: View {
    @Environment(Store.self) private var store
    @State private var message: String?

    var body: some View {
        let s = store.settings
        Form {
            if let v = store.activeVehicle {
                Section {
                    Picker(selection: Binding(get: { v.mainFuel }, set: { f in
                        var nv = v; nv.fuelType = f
                        if nv.fuelType2 == f { nv.fuelType2 = nil }
                        store.save(nv)
                    })) {
                        ForEach(FuelType.allCases) { Text($0.label).tag($0) }
                    } label: { Label(L("Fuel type"), systemImage: "fuelpump").labelStyle(.tile(.tileOrange)) }
                    Picker(selection: Binding(get: { v.fuelType2 }, set: { f in var nv = v; nv.fuelType2 = f; store.save(nv) })) {
                        Text(L("Nothing else")).tag(FuelType?.none)
                        ForEach(FuelType.allCases.filter { $0 != v.mainFuel }) { Text($0.label).tag(FuelType?.some($0)) }
                    } label: { Label(L("Also runs on"), systemImage: "drop").labelStyle(.tile(.tileGreen)) }
                } header: {
                    Text(L("Fuel · %@", v.name))
                }
            }

            Section(L("Units & display")) {
                Picker(selection: Binding(get: { s.language }, set: { v in store.update { $0.language = v } })) {
                    Text(verbatim: "English").tag(Language.en); Text(verbatim: "বাংলা").tag(Language.bn)
                } label: { Label(L("Language"), systemImage: "character.bubble").labelStyle(.tile(.tileBlue)) }
                Picker(selection: Binding(get: { s.currency }, set: { v in store.update { $0.currency = v } })) {
                    ForEach(currencies, id: \.value) { Text(L($0.label)).tag($0.value) }
                } label: { Label(L("Currency"), systemImage: "banknote").labelStyle(.tile(.tileGreen)) }
                Picker(selection: Binding(get: { s.distanceUnit }, set: { v in store.update { $0.distanceUnit = v } })) {
                    Text(L("Kilometres")).tag(DistanceUnit.km); Text(L("Miles")).tag(DistanceUnit.mi)
                } label: { Label(L("Distance"), systemImage: "ruler").labelStyle(.tile(.tileOrange)) }
                Picker(selection: Binding(get: { s.volumeUnit }, set: { v in store.update { $0.volumeUnit = v } })) {
                    Text(L("Litres")).tag(VolumeUnit.L); Text(L("Gallons")).tag(VolumeUnit.gal)
                } label: { Label(L("Fuel volume"), systemImage: "drop").labelStyle(.tile(.tileBlue)) }
                Picker(selection: Binding(get: { s.theme }, set: { v in store.update { $0.theme = v } })) {
                    Text(L("Automatic")).tag(Theme.system); Text(L("Light")).tag(Theme.light); Text(L("Dark")).tag(Theme.dark)
                } label: { Label(L("Appearance"), systemImage: "circle.lefthalf.filled").labelStyle(.tile(.tileViolet)) }
            }

            Section {
                Toggle(isOn: Binding(get: { s.notifications }, set: { v in Task { await setNotifications(v) } })) {
                    Label(L("Notifications"), systemImage: "bell").labelStyle(.tile(.tileRed))
                }
                .tint(.green)
            } footer: {
                Text(L("Service due dates (estimated from how much you ride), paper renewals, and a nudge if you forget to log fuel."))
            }
        }
        .navigationTitle(L("Configuration"))
        .navigationBarTitleDisplayMode(.inline)
        .alert(message ?? "", isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })) { Button(L("OK")) {} }
    }

    private func setNotifications(_ on: Bool) async {
        if on, !(await Notifications.requestPermission()) {
            message = L("Allow notifications for ZenRide in the iPhone Settings app to get reminders.")
            return
        }
        store.update { $0.notifications = on }
    }
}

struct BackupSettings: View {
    @Environment(Store.self) private var store
    @Environment(Backup.self) private var backup
    @State private var exporting = false
    @State private var importing = false
    @State private var pendingRestore: (AppData, String)?
    @State private var message: String?

    var body: some View {
        Form {
            Section(L("On this device")) {
                Button(L("Export backup file"), systemImage: "square.and.arrow.up") { exporting = true }.labelStyle(.tile(.tileBlue)).foregroundStyle(.primary)
                Button(L("Import backup file"), systemImage: "square.and.arrow.down") { importing = true }.labelStyle(.tile(.tilePurple)).foregroundStyle(.primary)
                ShareLink(item: ExportFile(name: "zenride-\(Day.today).csv", type: .commaSeparatedText, data: store.data.csv()), preview: SharePreview("ZenRide CSV")) {
                    Label(L("Export CSV"), systemImage: "tablecells").labelStyle(.tile(.tileGreen))
                }
            }
        }
        .navigationTitle(L("Backup"))
        .navigationBarTitleDisplayMode(.inline)
        .fileExporter(isPresented: $exporting, document: BackupFile(data: store.encoded(pretty: true)), contentType: .json, defaultFilename: "zenride-backup-\(Day.today)") { result in
            if case .success = result { message = L("Backup saved") }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
            do { pendingRestore = (try Restore(store: store, backup: backup).decode(try result.get()), L("file")) } catch { message = error.localizedDescription }
        }
        .restoreConfirmation($pendingRestore, store: store, backup: backup)
        .alert(message ?? "", isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })) { Button(L("OK")) {} }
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
        .navigationTitle(L("Vehicles"))
        .toolbar { Button(L("Add vehicle"), systemImage: "plus") { editor = .vehicle(nil) } }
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
            HStack {
                Image("Logo").resizable().scaledToFit().frame(height: 30).accessibilityLabel("ZenRide")
                Spacer()
                Menu {
                    Picker(L("Language"), selection: Binding(get: { store.settings.language }, set: { v in store.update { $0.language = v } })) {
                        Text(verbatim: "English").tag(Language.en); Text(verbatim: "বাংলা").tag(Language.bn)
                    }
                } label: {
                    Image(systemName: "character.bubble").font(.title3)
                }
                .accessibilityLabel(L("Language"))
            }
            .padding(.top, 24)
            Text("\(Text(L("Every ")).fontWeight(.light))\(Text(L("litre")).fontWeight(.bold))\(Text(L(",\nevery ")).fontWeight(.light))\(Text(L("kilometre")).fontWeight(.bold))\(Text(verbatim: ".").fontWeight(.light))")
                .font(.system(size: 40)).padding(.top, 28)
            Text(L("A quiet logbook for your bike, scooter or car.")).foregroundStyle(.secondary).padding(.top, 10)
            VStack(spacing: 10) {
                feature("drop", L("Real mileage, even from partial fills"), .lilac)
                feature("wrench.adjustable", L("Oil reminders by km or date"), .sky)
                feature("icloud", L("Backed up to your own Drive"), .rose)
            }
            .padding(.top, 26)
            Spacer()
            VStack(spacing: 10) {
                Button { addVehicle = true } label: { Text(L("Add your first vehicle")).frame(maxWidth: .infinity) }
                    .buttonStyle(.glassProminent).tint(.sun).foregroundStyle(Color.ink)
                Button { Task { await restore() } } label: { Text(L("Restore from Google Drive")).frame(maxWidth: .infinity) }
                    .buttonStyle(.glass)
                Button(L("Import a backup file")) { importing = true }.foregroundStyle(.secondary).padding(.top, 4)
            }
            .controlSize(.extraLarge)
            .font(.headline)
        }
        .padding(.horizontal, 20)
        .padding(.bottom, 12)
        .id(store.settings.language)
        .sheet(isPresented: $addVehicle) { VehicleFormView(existing: nil) }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
            do { pendingRestore = (try Restore(store: store, backup: backup).decode(try result.get()), L("file")) } catch { message = error.localizedDescription }
        }
        .restoreConfirmation($pendingRestore, store: store, backup: backup)
        .alert(message ?? "", isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })) { Button(L("OK")) {} }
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
            if let remote = try await backup.fetchRemote() { pendingRestore = (remote, "Google Drive") } else { message = L("No backup found in your Drive yet.") }
        } catch { message = error.localizedDescription }
    }
}
